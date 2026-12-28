'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { Preteur, PretRecu, Serments as Donnees } from '@/lib/etat'
import { dateFr, euros, moisFr } from '@/lib/outils'
import { Titre } from './dessins'
import { Barre, Euros } from './base'

function quand(p: Preteur, partage: number) {
  if (p.du <= 0) return 'Entièrement remboursé'
  if (!p.fin || !p.debut) return 'Indiquez une mensualité dans La Forge'
  if (p.actuel) return <><span className="warn">{partage > 1 ? 'Reçoit sa part des virements' : 'Reçoit les virements'}</span> jusqu’en {moisFr(p.fin)}</>
  return `Dès ${moisFr(p.debut)}, jusqu’en ${moisFr(p.fin)}`
}

export function Serments({ s, achat }: { s: Donnees; achat: PretRecu[] }) {
  const recus = achat.filter((o) => o.montant > 0), recu = recus.reduce((t, o) => t + o.montant, 0), paye = achat.filter((o) => o.montant < 0)
  const [qui, setQui] = useState(0), [tout, setTout] = useState(false)
  const lignes = s.versements.filter((v) => !qui || v.preteurId === qui), vues = tout ? lignes : lignes.slice(0, 6), partage = s.preteurs.filter((p) => p.actuel).length
  if (!s.preteurs.length) return <div className="wrap"><section className="sheet narrow"><h1>Les Serments</h1><p>Aucun prêt n’est enregistré.</p><div><Link className="btn" href="/forge">Ajouter un prêteur dans La Forge</Link></div></section></div>
  return (
    <div className="wrap">
      <section className="sheet enlumine"><Titre titre="Les Serments" sous="Le prêt de la maison, sans intérêts" sujet="serments" />
        <div><p className="soft">Reste à rembourser</p><p className="tot" style={{ fontSize: 'clamp(46px,9vw,68px)' }}><Euros n={s.du} /></p></div><Barre part={1 - s.du / s.total} />
        <div className="row"><span>{euros(s.total - s.du)} remboursés sur {euros(s.total)}</span><span>{!s.du ? 'Tous les serments sont tenus' : s.fin ? `${euros(s.mensualite)} par mois, fin estimée en ${moisFr(s.fin)}` : 'Mensualité à régler dans La Forge'}</span></div></section>
      {achat.length > 0 && <section className="sheet"><div><h2>Le prêt vu par vos relevés</h2><p className="soft">Les opérations rangées dans « achat de la maison »</p></div>
        <p className={recu === s.total ? 'bon' : 'warn'}>{recu === s.total ? `Les virements reçus font bien ${euros(recu)}, le montant exact du prêt.` : `Virements reçus : ${euros(recu)}, pour un prêt de ${euros(s.total)}. ${recu < s.total ? 'Il manque' : 'Il y a en trop'} ${euros(Math.abs(s.total - recu))}.`}</p>
        <details><summary>Voir les {achat.length} opérations</summary><div className="list">{[...recus, ...paye].map((o) => <div className="row" key={o.id}><span><b>{dateFr(o.date, true)}</b><br /><span className="soft">{o.libelle}</span></span><Euros n={o.montant} plus /></div>)}</div></details></section>}
      <div className="two">
        <section className="sheet"><div className="row"><div><h2>À qui nous devons</h2><p className="soft">Dans l’ordre des tours choisi dans La Forge</p></div><Link className="btn" href="/forge#serments">Changer</Link></div>
          <div className="list">{s.preteurs.map((p) => <div className="budget" key={p.id}><div className="row"><b>{p.nom}</b><span>reste <b><Euros n={p.du} /></b></span></div><Barre part={1 - p.du / p.montant} /><p className="soft">{quand(p, partage)}</p></div>)}</div></section>
        <section className="sheet"><div><h2>Les versements passés</h2><p className="soft">Ajoutés à chaque Conseil scellé</p></div>
          {s.versements.length ? <><select aria-label="Filtrer par personne" value={qui} onChange={(e) => setQui(Number(e.target.value))}><option value={0}>Tout le monde</option>{s.preteurs.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}</select>
            <div className="list">{vues.map((v) => <div className="row" key={v.id}><span><b>{dateFr(v.date, true)}</b>, {s.preteurs.find((p) => p.id === v.preteurId)?.nom}<br /><span className="soft">Reste dû ensuite : {euros(v.reste)}</span></span><Euros n={v.montant} /></div>)}{!lignes.length && <p>Aucun versement pour cette personne.</p>}</div>
            {lignes.length > 6 && <button onClick={() => setTout(!tout)}>{tout ? 'Voir moins' : `Voir les ${lignes.length} versements`}</button>}</>
            : <p>Aucun versement pour l’instant. Pendant le Conseil, rangez le virement dans la catégorie Serments pour le voir apparaître ici.</p>}</section>
      </div>
    </div>
  )
}
