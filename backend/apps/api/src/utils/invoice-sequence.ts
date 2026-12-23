import { InvoiceDocType, Prisma } from '@prisma/client';

export function getFiscalYear(
  fyStartMonth: number = 4,
  now: Date = new Date()
): { fiscalYear: string; prefixYear: number } {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const startYear = month >= fyStartMonth ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return {
    fiscalYear: `${startYear}-${endShort}`,
    prefixYear: startYear,
  };
}

/**
 * Row-locked sequential document generator guaranteeing zero gaps across
 * concurrent checkouts. Must be called inside a Prisma transaction.
 */
export async function nextSequentialDocumentNumber(
  tx: Prisma.TransactionClient,
  restaurantId: string,
  fyStartMonth: number,
  docType: InvoiceDocType
): Promise<string> {
  const { fiscalYear, prefixYear } = getFiscalYear(fyStartMonth);

  await tx.invoiceSequence.upsert({
    where: {
      restaurant_id_fiscal_year_doc_type: {
        restaurant_id: restaurantId,
        fiscal_year: fiscalYear,
        doc_type: docType,
      },
    },
    create: {
      restaurant_id: restaurantId,
      fiscal_year: fiscalYear,
      doc_type: docType,
      last_number: 0,
    },
    update: {},
  });

  const rows = await tx.$queryRaw<Array<{ last_number: number }>>`
    SELECT last_number
    FROM invoice_sequences
    WHERE restaurant_id = ${restaurantId}
      AND fiscal_year = ${fiscalYear}
      AND doc_type = ${docType}::"InvoiceDocType"
    FOR UPDATE
  `;

  const current = rows[0]?.last_number ?? 0;
  const nextNumber = current + 1;

  await tx.invoiceSequence.update({
    where: {
      restaurant_id_fiscal_year_doc_type: {
        restaurant_id: restaurantId,
        fiscal_year: fiscalYear,
        doc_type: docType,
      },
    },
    data: { last_number: nextNumber },
  });

  const prefix = docType === InvoiceDocType.CREDIT_NOTE ? 'CN' : 'INV';
  return `${prefix}-${prefixYear}-${String(nextNumber).padStart(4, '0')}`;
}
