import { Intendance } from '@/composants/intendance'
import { reglage } from '@/lib/bd'
import { budgets, toutesCategories, entrer } from '@/lib/etat'

export const metadata = { title: 'L’Intendance' }

export default async function Page({ searchParams }: { searchParams: Promise<{ mois?: string }> }) {
  await entrer()
  const b = budgets(Number((await searchParams).mois))
  return <Intendance key={b.budget.numero} categories={toutesCategories()} {...b} mensualite={Number(reglage('mensualite') ?? 0)} />
}
