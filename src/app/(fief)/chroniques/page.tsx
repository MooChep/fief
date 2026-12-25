import { Chroniques } from '@/composants/chroniques'
import { categories, coffres, comptes, historique, entrer } from '@/lib/etat'

export const metadata = { title: 'Les Chroniques' }

export default async function Page() {
  await entrer()
  return <Chroniques passe={historique()} categories={categories()} comptes={comptes()} fortune={coffres().reduce((s, c) => s + c.solde, 0)} />
}
