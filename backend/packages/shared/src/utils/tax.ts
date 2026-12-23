export interface TaxComponentConfig {
  name: string;
  rateBps: number; // e.g. 250 = 2.50%
}

export interface TaxSlabConfig {
  id: string;
  name: string;
  totalRateBps: number; // e.g. 500 = 5.00%
  components: readonly TaxComponentConfig[];
}

export interface TaxComponentAmount {
  name: string;
  rateBps: number;
  amountMinor: number;
}

export interface TaxCalculationResult {
  taxableBaseMinor: number;
  totalTaxMinor: number;
  grossTotalMinor: number;
  components: TaxComponentAmount[];
}

/**
 * Compute inclusive or exclusive tax in integer minor units.
 * Uses odd-paise remainder adjustment so component amounts sum exactly to totalTaxMinor.
 */
export function calculateTax(
  amountMinor: number,
  slab: TaxSlabConfig,
  taxInclusive: boolean
): TaxCalculationResult {
  const safeAmount = Math.max(0, Math.round(amountMinor));

  if (safeAmount === 0 || slab.totalRateBps <= 0) {
    return {
      taxableBaseMinor: safeAmount,
      totalTaxMinor: 0,
      grossTotalMinor: safeAmount,
      components: slab.components.map((c) => ({
        name: c.name,
        rateBps: c.rateBps,
        amountMinor: 0,
      })),
    };
  }

  let taxableBaseMinor: number;
  let totalTaxMinor: number;
  let grossTotalMinor: number;

  if (taxInclusive) {
    taxableBaseMinor = Math.round(
      (safeAmount * 10000) / (10000 + slab.totalRateBps)
    );
    totalTaxMinor = safeAmount - taxableBaseMinor;
    grossTotalMinor = safeAmount;
  } else {
    taxableBaseMinor = safeAmount;
    totalTaxMinor = Math.round((safeAmount * slab.totalRateBps) / 10000);
    grossTotalMinor = taxableBaseMinor + totalTaxMinor;
  }

  const components: TaxComponentAmount[] = [];
  if (slab.components.length === 0) {
    components.push({
      name: slab.name,
      rateBps: slab.totalRateBps,
      amountMinor: totalTaxMinor,
    });
  } else {
    let allocated = 0;
    for (let i = 0; i < slab.components.length; i++) {
      const comp = slab.components[i];
      const isLast = i === slab.components.length - 1;
      const compAmount = isLast
        ? totalTaxMinor - allocated
        : Math.round((totalTaxMinor * comp.rateBps) / slab.totalRateBps);

      allocated += compAmount;
      components.push({
        name: comp.name,
        rateBps: comp.rateBps,
        amountMinor: compAmount,
      });
    }
  }

  return {
    taxableBaseMinor,
    totalTaxMinor,
    grossTotalMinor,
    components,
  };
}
