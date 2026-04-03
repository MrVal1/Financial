import { getOrders, getPeaValues } from './actions';
import Dashboard from '@/components/Dashboard';

export const dynamic = 'force-dynamic'; // Ensures page isn't statically cached so db updates show immediately

export default async function Home() {
  const orders = await getOrders();
  const peaValues = await getPeaValues();

  return (
    <main>
      <Dashboard orders={orders} peaValues={peaValues} />
    </main>
  );
}
