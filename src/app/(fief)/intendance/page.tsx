import { Intendance } from '@/composants/intendance'
import { reglage } from '@/lib/bd'
import { budgets, categories, entrer } from '@/lib/etat'

export const metadata = { title: 'L’Intendance' }

export default async function Page() {
  await entrer()
  return <Intendance categories={categories()} {...budgets()} mensualite={Number(reglage('mensualite') ?? 0)} />
}
