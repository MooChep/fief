import { Chroniques } from '@/composants/chroniques'
import { toutesCategories, coffres, comptes, historique, vieCoffres, entrer } from '@/lib/etat'

export const metadata = { title: 'Les Chroniques' }

export default async function Page() {
  await entrer()
  return <Chroniques passe={historique()} categories={toutesCategories()} comptes={comptes()} vies={vieCoffres()} fortune={coffres().reduce((s, c) => s + c.solde, 0)} />
}
