import { OrderType } from '@food-platform/shared';
import { CustomerMenuView } from '@/components/customer/CustomerMenuView';

export default function TakeawayPage() {
  return <CustomerMenuView mode={OrderType.TAKEAWAY} />;
}
