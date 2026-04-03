import { getOrders, getAssetMappings } from '@/app/actions';
import MarketCharts from '@/components/MarketCharts';

export const dynamic = 'force-dynamic';

export default async function MarketsPage() {
  const orders = await getOrders();
  const mappings = await getAssetMappings();
  
  const uniqueAssets = Array.from(new Set(orders.map(o => o.asset)));

  return (
    <main>
      <MarketCharts assets={uniqueAssets} mappings={mappings} />
    </main>
  );
}
