import { Serments } from '@/composants/serments'
import { achatMaison, serments, entrer } from '@/lib/etat'

export const metadata = { title: 'Les Serments' }

export default async function Page() {
  await entrer()
  return <Serments achat={achatMaison()} s={serments()} />
}
