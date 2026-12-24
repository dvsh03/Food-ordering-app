import { OrderType } from '@food-platform/shared';
import { CustomerMenuView } from '@/components/customer/CustomerMenuView';

export default async function TableOrderPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <CustomerMenuView mode={OrderType.DINE_IN} tableToken={token} />;
}
