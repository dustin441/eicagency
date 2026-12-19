import { requireClientAccess } from '@/lib/auth-guard';
import BarbriBrandPage from '@/components/BarbriBrandPage';
import type { Search } from '@/services/barbri-brand-core';
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requireClientAccess('barbri-criticalpass');
  return <BarbriBrandPage brand="criticalpass" search={await searchParams} />;
}
