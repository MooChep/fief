import { redirect } from 'next/navigation'
import { Connexion } from '@/composants/porte'
import { MAX_COMPTES, nombreComptes, utilisateur } from '@/lib/auth'

export const metadata = { title: 'Connexion' }

export default async function Page() {
  if (await utilisateur()) redirect('/')
  const n = nombreComptes()
  if (!n) redirect('/inscription')
  return <main className="wrap"><Connexion place={n < MAX_COMPTES} /></main>
}
