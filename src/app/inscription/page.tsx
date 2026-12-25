import { redirect } from 'next/navigation'
import { Inscription } from '@/composants/porte'
import { codeInvitation, MAX_COMPTES, nombreComptes, utilisateur } from '@/lib/auth'

export const metadata = { title: 'Créer mon accès' }

export default async function Page() {
  if (await utilisateur()) redirect('/')
  const n = nombreComptes()
  if (n >= MAX_COMPTES) redirect('/connexion')
  codeInvitation()
  return <main className="wrap"><Inscription premier={!n} /></main>
}
