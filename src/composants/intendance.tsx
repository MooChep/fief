'use client'

import { useState } from 'react'
import { budgeter } from '@/lib/actions'
import type { Budget, Categorie } from '@/lib/etat'
import { euros, periode } from '@/lib/outils'
import { Titre } from './dessins'
import { Barre, Euros, Message, Montant, useAction } from './base'

export function Intendance({ categories: toutes, dernier, actuel, suivant, moyennes, mensualite }: {
  categories: Categorie[]; dernier: Budget | null; actuel: Budget; suivant: Budget; moyennes: Record<number, number>; mensualite: number
}) {
  const [vue, setVue] = useState<'dernier' | 'actuel' | 'suivant'>('actuel')
  const { occupe, reponse, lancer } = useAction()
  const b = vue === 'dernier' && dernier ? dernier : vue === 'suivant' ? suivant : actuel, fige = vue === 'dernier'
  const categories = toutes.filter((c) => !c.archive || b.reel?.[c.id] || (fige && b.prevu[c.id]))
  const depenses = categories.filter((c) => c.sens === 'depense'), revenus = categories.filter((c) => c.sens === 'revenu')
  const total = (l: Categorie[], m: Record<number, number>) => l.reduce((s, c) => s + (m[c.id] ?? 0), 0)
  const prevuR = total(revenus, b.prevu), prevuD = total(depenses, b.prevu)
  const reprendre = () => lancer(() => budgeter(b.numero, Object.fromEntries(categories.filter((c) => !c.archive && c.role !== 'serments').map((c) => [c.id, Math.max(0, moyennes[c.id] ?? 0)]))))

  const ligne = (c: Categorie) => {
    const prevu = b.prevu[c.id] ?? 0, reel = b.reel?.[c.id] ?? 0, reste = prevu - reel, depense = c.sens === 'depense'
    const repere = c.role === 'serments' ? mensualite && `Mensualité du prêt : ${euros(mensualite)}` : moyennes[c.id] && `Moyenne récente : ${euros(moyennes[c.id])}`
    return (
      <div className="budget" key={c.id}>
        <div className="row fixe"><label htmlFor={`b${c.id}`}><b>{c.nom}</b> <span className="soft">{c.description}</span>{!b.reel && repere ? <><br /><span className="soft">{repere}</span></> : null}</label>
          {fige ? <Euros n={prevu} /> : <Montant id={`b${c.id}`} key={`${b.numero}-${prevu}`} valeur={prevu} change={(n) => lancer(() => budgeter(b.numero, { [c.id]: Math.max(0, n) }))} />}</div>
        {b.reel && <><Barre part={prevu ? reel / prevu : reel > 0 ? 1 : 0} trop={depense && prevu > 0 && reste < 0} />
          <p className="soft">{euros(reel)} {depense ? 'dépensés' : 'reçus'}{depense && (!prevu ? (reel ? ', non prévus' : '') : reste >= 0 ? `, reste ${euros(reste)}` : <b className="neg">, dépassé de {euros(-reste)}</b>)}</p></>}
      </div>
    )
  }
  const onglet = (v: typeof vue, nom: string) => <button aria-pressed={vue === v} onClick={() => setVue(v)}>{nom}</button>
  return (
    <div className="wrap"><section className={'sheet enlumine narrow' + (occupe ? ' occupe' : '')}>
      <Titre titre="L’Intendance" sous={`Le budget ${periode(b.debut, b.fin)}`} sujet="intendance" />
      <div className="seg">{dernier && onglet('dernier', 'Précédente')}{onglet('actuel', 'En cours')}{onglet('suivant', 'Suivante')}</div>
      {!b.reel && <p>Indiquez ce que vous prévoyez. Les dépenses réelles s’ajouteront pendant le Conseil.</p>}
      <h2>Les Récoltes <span className="soft">(revenus)</span></h2><div className="list">{revenus.map(ligne)}</div>
      <h2>Les Tributs <span className="soft">(dépenses)</span></h2><div className="list">{depenses.filter((c) => !fige || b.prevu[c.id] || b.reel?.[c.id]).map(ligne)}</div>
      <div className="list"><div className="row"><span>Récoltes prévues</span><Euros n={prevuR} /></div><div className="row"><span>Tributs prévus</span><Euros n={-prevuD} /></div>
        <div className="row"><span className="tot">Butin espéré</span><span className="tot"><Euros n={prevuR - prevuD} /></span></div></div>
      {!fige && Object.keys(moyennes).length > 0 && <button disabled={occupe} onClick={reprendre}>Reprendre les moyennes récentes</button>}
      <Message r={reponse} />
    </section></div>
  )
}
