'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { connecter, inscrire } from '@/lib/actions'
import { Titre } from './dessins'
import { Message } from './base'

export function Connexion({ place }: { place: boolean }) {
  const [r, action, occupe] = useActionState(connecter, {})
  return (
    <form action={action} className="sheet enlumine porte">
      <Titre titre="Le Fief" sous="Qui frappe à la porte ?" sujet="porte" />
      <label>E-mail<input name="email" type="email" autoComplete="username" required /></label>
      <label>Mot de passe<input name="motDePasse" type="password" autoComplete="current-password" required /></label>
      <Message r={r} />
      <button className="go" disabled={occupe}>Entrer</button>
      {place && <Link href="/inscription">Créer mon accès avec le code d’invitation</Link>}
    </form>
  )
}

export function Inscription({ premier }: { premier: boolean }) {
  const [r, action, occupe] = useActionState(inscrire, {})
  return (
    <form action={action} className="sheet enlumine porte">
      <Titre titre="Créer mon accès" sous="Le Fief n’accepte que deux personnes." sujet="porte" />
      <label>Prénom<input name="nom" autoComplete="given-name" required maxLength={80} /></label>
      <label>E-mail<input name="email" type="email" autoComplete="username" required /></label>
      <label>Mot de passe, 10 caractères au moins<input name="motDePasse" type="password" autoComplete="new-password" minLength={10} required /></label>
      <label>Code d’invitation<input name="code" autoComplete="off" required /></label>
      <p className="soft">Le code s’affiche dans la fenêtre noire au démarrage. Il est aussi dans le fichier donnees/code-invitation.txt.</p>
      <Message r={r} />
      <button className="go" disabled={occupe}>Créer mon accès</button>
      {!premier && <Link href="/connexion">J’ai déjà un accès</Link>}
    </form>
  )
}
