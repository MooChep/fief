'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SYMBOLES } from './dessins'

const LIENS = [
  ['/', 'fief', 'Le ', 'Fief', 'Accueil'], ['/intendance', 'intendance', 'L’', 'Intendance', 'Budget'], ['/chroniques', 'chroniques', 'Les ', 'Chroniques', 'Analyse'],
  ['/serments', 'serments', 'Les ', 'Serments', 'Prêt'], ['/forge', 'forge', 'La ', 'Forge', 'Réglages'],
] as const

export function Menu() {
  const ici = usePathname()
  return (
    <nav aria-label="Navigation">
      {LIENS.map(([href, symbole, article, nom, clair]) => (
        <Link key={href} href={href} aria-current={ici === href || (href === '/' && ici === '/conseil') ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" className="gravure" strokeWidth="1.1" aria-hidden>{SYMBOLES[symbole]}</svg>
          <span><span className="art">{article}</span>{nom}</span><small>{clair}</small>
        </Link>
      ))}
    </nav>
  )
}
