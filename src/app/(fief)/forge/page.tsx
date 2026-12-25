import { Forge } from '@/composants/forge'
import { categories, coffres, comptes, serments, entrer } from '@/lib/etat'

export const metadata = { title: 'La Forge' }

export default async function Page() {
  const u = await entrer()
  return <Forge coffres={coffres()} pret={serments()} comptes={comptes()} categories={categories()} nom={u.nom} />
}
