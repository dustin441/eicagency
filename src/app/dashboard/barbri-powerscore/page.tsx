import { requireClientAccess } from '@/lib/auth-guard';
import BarbriBrandPage from '@/components/BarbriBrandPage';
import type { Search } from '@/services/barbri-brand-core';
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requireClientAccess('barbri-powerscore');
  return <BarbriBrandPage brand="powerscore" search={await searchParams} />;
}
