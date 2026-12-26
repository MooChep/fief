import { Intendance } from '@/composants/intendance'
import { reglage } from '@/lib/bd'
import { budgets, toutesCategories, entrer } from '@/lib/etat'

export const metadata = { title: 'L’Intendance' }

export default async function Page() {
  await entrer()
  return <Intendance categories={toutesCategories()} {...budgets()} mensualite={Number(reglage('mensualite') ?? 0)} />
}
