import { Forge } from '@/composants/forge'
import { adaptation, bilanOuvert, categories, coffres, comptes, mouvements, serments, entrer } from '@/lib/etat'

export const metadata = { title: 'La Forge' }

export default async function Page() {
  const u = await entrer()
  return <Forge coffres={coffres()} pret={serments()} comptes={comptes()} categories={categories()} mouvements={mouvements()} adaptation={adaptation()} ouvert={!!bilanOuvert()} nom={u.nom} />
}
