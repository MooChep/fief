'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { budgeter } from '@/lib/actions'
import type { Budget, BudgetVu, Categorie } from '@/lib/etat'
import { dateCourte, deMois, euros, moisFr, signe } from '@/lib/outils'
import { Titre } from './dessins'
import { Barre, Euros, Message, Montant, useAction } from './base'
import { lisible } from './libelle'

export function Intendance({ categories: toutes, budget: b, avant, liste, moyennes, mensualite, operations }: {
  categories: Categorie[]; budget: Budget; avant: Budget | null; liste: { numero: number; mois: string; genre: BudgetVu }[]; moyennes: Record<number, number>; mensualite: number
  operations: { id: number; date: string; libelle: string; montant: number; categorieId: number }[]
}) {
  const { occupe, reponse, lancer } = useAction(), route = useRouter()
  const place = liste.findIndex((x) => x.numero === b.numero), genre = liste[place].genre, fige = genre === 'passe', bilan = genre === 'passe' && b.reel
  const categories = toutes.filter((c) => c.role !== 'maison').filter((c) => !c.archive || b.reel?.[c.id] || (fige && b.prevu[c.id]))
  const depenses = categories.filter((c) => c.sens === 'depense'), revenus = categories.filter((c) => c.sens === 'revenu')
  const total = (l: Categorie[], m: Record<number, number>) => l.reduce((s, c) => s + (m[c.id] ?? 0), 0)
  const prevuR = total(revenus, b.prevu), prevuD = total(depenses, b.prevu)
  const reprendre = () => lancer(() => budgeter(b.numero, Object.fromEntries(categories.filter((c) => !c.archive && c.role !== 'serments').map((c) => [c.id, Math.max(0, moyennes[c.id] ?? 0)]))))
  const depasses = bilan ? depenses.map((c) => ({ c, trop: (b.reel![c.id] ?? 0) - (b.prevu[c.id] ?? 0) })).filter((x) => b.prevu[x.c.id] && x.trop > 0).sort((x, y) => y.trop - x.trop) : []

  const ligne = (c: Categorie) => {
    const prevu = b.prevu[c.id] ?? 0, reel = b.reel?.[c.id] ?? 0, reste = prevu - reel, depense = c.sens === 'depense', ecart = avant?.reel ? reel - (avant.reel[c.id] ?? 0) : 0
    const repere = c.role === 'serments' ? mensualite && `Mensualité du prêt : ${euros(mensualite)}` : moyennes[c.id] && `Moyenne récente : ${euros(moyennes[c.id])}`
    const siennes = operations.filter((o) => o.categorieId === c.id)
    return (
      <div className="budget" key={c.id}>
        <div className="row fixe"><label htmlFor={fige ? undefined : `b${c.id}`}><b>{c.nom}</b> <span className="soft">{c.description}</span>{!b.reel && repere ? <><br /><span className="soft">{repere}</span></> : null}</label>
          {fige ? <Euros n={reel} /> : <Montant id={`b${c.id}`} key={`${b.numero}-${prevu}`} valeur={prevu} change={(n) => lancer(() => budgeter(b.numero, { [c.id]: Math.max(0, n) }))} />}</div>
        {b.reel && <><Barre part={prevu ? reel / prevu : reel > 0 ? 1 : 0} trop={depense && prevu > 0 && reste < 0} />
          <p className="soft">{fige ? (prevu ? `Prévu ${euros(prevu)}` : 'Aucun montant prévu') : `${euros(reel)} ${depense ? 'dépensés' : 'reçus'}`}{depense && (!prevu ? (reel && !fige ? ', non prévus' : '') : reste >= 0 ? `, reste ${euros(reste)}` : <b className="neg">, dépassé de {euros(-reste)}</b>)}
            {fige && avant?.reel && <><br />{ecart ? `${signe(ecart)} par rapport à ${moisFr(avant.mois)}` : `Comme en ${moisFr(avant.mois)}`}</>}</p></>}
        {fige && siennes.length > 0 && <details><summary>Voir {siennes.length > 1 ? `les ${siennes.length} opérations` : 'l’opération'}</summary><div className="list">{siennes.map((o) => <div className="row serre" key={o.id}><span>{lisible(o.libelle)}<br /><span className="soft">{dateCourte(o.date)}</span></span><Euros n={o.montant} plus /></div>)}</div></details>}
      </div>
    )
  }
  const fleche = (n: number, signe: string, nom: string) => (liste[n] ? <Link className="btn" href={`/intendance?mois=${liste[n].numero}`} scroll={false} aria-label={`${nom} : ${moisFr(liste[n].mois)}`}>{signe}</Link> : <span className="btn vide" aria-hidden>{signe}</span>)
  const resume = (nom: string, prevu: number, reel: number) => <tr key={nom}><th scope="row">{nom}</th><td className="num">{euros(prevu)}</td><td className="num"><b>{euros(reel)}</b></td><td className="num">{signe(reel - prevu)}</td></tr>
  const GENRES = { passe: '', actuel: ', en cours', suivant: ', à préparer' }
  return (
    <div className="wrap"><section className={'sheet enlumine narrow' + (occupe ? ' occupe' : '')}>
      <Titre titre="L’Intendance" sous={`Le budget ${deMois(b.mois)}${GENRES[genre]}`} sujet="intendance" />
      <div className="choixmois" role="group" aria-label="Choisir un mois">{fleche(place - 1, '‹', 'Mois précédent')}
        <select aria-label="Mois affiché" value={b.numero} onChange={(e) => route.push(`/intendance?mois=${e.target.value}`, { scroll: false })}>{liste.slice().reverse().map((x) => <option key={x.numero} value={x.numero}>{moisFr(x.mois)}</option>)}</select>
        {fleche(place + 1, '›', 'Mois suivant')}</div>
      {!b.reel && <p>Indiquez ce que vous prévoyez. Les dépenses réelles s’ajouteront pendant le Conseil.</p>}
      {bilan && <><table className="resume"><thead><tr><th /><th scope="col">Prévu</th><th scope="col">Réel</th><th scope="col">Écart</th></tr></thead><tbody>
        {resume('Récoltes', prevuR, total(revenus, bilan))}{resume('Tributs', prevuD, total(depenses, bilan))}{resume('Butin', prevuR - prevuD, total(revenus, bilan) - total(depenses, bilan))}</tbody></table>
        {depasses.length > 0 ? <p>Budgets dépassés : {depasses.map(({ c, trop }) => `${c.nom} (${signe(trop)})`).join(', ')}.</p> : <p>{prevuD ? 'Aucun budget n’a été dépassé.' : 'Aucune dépense n’avait été prévue pour ce mois.'}</p>}</>}
      <h2>Les Récoltes <span className="soft">(revenus)</span></h2><div className="list">{revenus.map(ligne)}</div>
      <h2>Les Tributs <span className="soft">(dépenses)</span></h2><div className="list">{depenses.filter((c) => !fige || b.prevu[c.id] || b.reel?.[c.id]).sort((x, y) => (fige ? (b.reel?.[y.id] ?? 0) - (b.reel?.[x.id] ?? 0) : 0)).map(ligne)}</div>
      {!bilan && <div className="list"><div className="row"><span>Récoltes prévues</span><Euros n={prevuR} /></div><div className="row"><span>Tributs prévus</span><Euros n={-prevuD} /></div>
        <div className="row"><span className="tot">Butin espéré</span><span className="tot"><Euros n={prevuR - prevuD} /></span></div></div>}
      {!fige && Object.keys(moyennes).length > 0 && <button disabled={occupe} onClick={reprendre}>Reprendre les moyennes récentes</button>}
      <Message r={reponse} />
    </section></div>
  )
}
