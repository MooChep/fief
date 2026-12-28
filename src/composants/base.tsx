'use client'

import { useCallback, useState, useTransition } from 'react'
import type { Reponse } from '@/lib/actions'
import { centimes, euros, nombre } from '@/lib/outils'

export const Euros = ({ n, plus = false }: { n: number; plus?: boolean }) =>
  <span className={'num' + (plus && n ? (n < 0 ? ' neg' : ' pos') : '')}>{plus && n > 0 ? '+' : ''}{euros(n)}</span>

export const Barre = ({ part, trop = false }: { part: number; trop?: boolean }) =>
  <div className="bar"><i className={trop ? 'over' : ''} style={{ width: `${Math.min(100, Math.max(0, part * 100 || 0))}%` }} /></div>

/** Lance une action du serveur et garde son message. */
export function useAction() {
  const [occupe, demarrer] = useTransition()
  const [reponse, setReponse] = useState<Reponse>({})
  const lancer = (action: () => Promise<Reponse | void>, ensuite?: (r: Reponse) => void) =>
    demarrer(async () => {
      let r: Reponse
      try {
        r = (await action()) ?? {}
      } catch (e) {
        if (String((e as { digest?: string })?.digest).startsWith('NEXT_')) throw e
        r = { erreur: 'Le Fief ne répond pas. Vérifiez la connexion et réessayez.' }
      }
      setReponse(r)
      if (!r.erreur) ensuite?.(r)
    })
  return { occupe, reponse, lancer, effacer: useCallback(() => setReponse({}), []) }
}

export const Message = ({ r }: { r: Reponse }) =>
  <div role="status">{r.info && <p className="bon lignes">{r.info}</p>}{r.erreur && <p className="erreur lignes">{r.erreur}</p>}</div>

/** Champ de montant : prévient quand on quitte le champ, seulement si la valeur a changé. */
export function Montant({ valeur, change, ...reste }: { valeur: number | null; change: (n: number) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'defaultValue' | 'value'>) {
  const affiche = valeur === null ? '' : nombre(valeur)
  return <input key={affiche} className="n" inputMode="decimal" autoComplete="off" {...reste} defaultValue={affiche} onFocus={(e) => e.target.select()}
    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
    onBlur={(e) => {
      const n = centimes(e.target.value)
      if (n === null) e.target.value = affiche
      else if (n !== valeur) change(n)
      else e.target.value = affiche
    }} />
}

export function Texte({ valeur, change, ...reste }: { valeur: string; change: (s: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'defaultValue' | 'value'>) {
  return <input key={valeur} type="text" maxLength={80} {...reste} defaultValue={valeur} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
    onBlur={(e) => { const t = e.target.value.trim(); if (!t) e.target.value = valeur; else if (t !== valeur) change(t) }} />
}
