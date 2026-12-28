'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { Categorie, Compte, Historique, VieCoffre } from '@/lib/etat'
import { euros, moisCourt, deMois, moisFr, nombre } from '@/lib/outils'
import { Titre } from './dessins'
import { Barre, Euros } from './base'
import { VieDesCoffres } from './vie'

export function Chroniques({ passe, categories, comptes, fortune, vies }: { passe: Historique[]; categories: Categorie[]; comptes: Compte[]; fortune: number; vies: VieCoffre[] }) {
  const [n, setN] = useState(6)
  const vus = passe.slice(-n), butins = vus.map((b) => b.recettes - b.depenses), max = Math.max(1, ...butins.map(Math.abs)), total = butins.reduce((a, b) => a + b, 0)
  const moyennes = categories.filter((c) => c.sens === 'depense' && c.role !== 'maison').map((c) => ({ ...c, m: Math.round(vus.reduce((s, b) => s + (b.categories[c.id] ?? 0), 0) / (vus.length || 1)) })).filter((c) => c.m > 0).sort((a, b) => b.m - a.m)
  const enChemin = fortune - comptes.reduce((s, c) => s + c.solde, 0)
  const genre = { courant: 'compte courant', livret: 'livret', saisi: 'bourse' }
  return (
    <div className="wrap">
      <section className="sheet enlumine">
        <Titre titre="Les Chroniques" sous="L’analyse de vos finances" sujet="chroniques" />
          {passe.length > 6 && <div className="seg">{[6, 12].map((x) => <button key={x} aria-pressed={n === x} onClick={() => setN(x)}>{x} mois</button>)}</div>}
        {vus.length ? <><h2 className="chiffre">{euros(Math.abs(total))} {total < 0 ? 'puisés' : 'mis de côté'}</h2><p className="soft">Butin de chaque mois, en euros, sans l’achat de la maison. En rouge, un mois où il a fallu puiser.</p>
          <div><div className="cols">{vus.map((b, i) => <div key={b.id} title={`${moisFr(b.fin)} : ${euros(butins[i])}`}><span className="num">{vus.length <= 6 ? nombre(Math.round(butins[i] / 100) * 100) : ''}</span><i className={butins[i] < 0 ? 'm' : ''} style={{ height: `${(Math.abs(butins[i]) / max) * 82}%`, maxWidth: 120, width: '100%', margin: '0 auto' }} /></div>)}</div>
            <div className="lab">{vus.map((b) => <span key={b.id}>{moisCourt(b.fin)}</span>)}</div></div></>
          : <><p>Les Chroniques s’écriront après votre premier Conseil scellé.</p><div><Link className="btn go" href="/conseil">Aller au Conseil</Link></div></>}
      </section>
      {vies.length > 0 && <section className="sheet"><div><h2>La vie des Coffres</h2><p className="soft">Montant de chaque coffre, de sa création à sa suppression, en euros. Touchez la courbe pour lire une date.</p></div><VieDesCoffres vies={vies} /></section>}
      <div className="two">
        {moyennes.length > 0 && <section className="sheet"><div><h2>Où partent les Tributs</h2><p className="soft">Dépense moyenne par mois</p></div>
          <div className="list">{moyennes.map((c) => <div className="budget" key={c.id}><div className="row"><span><b>{c.nom}</b> <span className="soft">{c.description}</span></span><Euros n={c.m} /></div><Barre part={c.m / moyennes[0].m} /></div>)}</div></section>}
        <section className="sheet"><div><h2>Où dort le Trésor</h2><p className="soft">Solde de chaque compte</p></div>
          <div className="list">{comptes.map((c) => <div className="row" key={c.id}><span><b>{c.nom}</b> <span className="soft">{genre[c.type]}</span></span><Euros n={c.solde} /></div>)}
            {enChemin !== 0 && <div className="row"><span>En chemin entre deux comptes</span><Euros n={enChemin} /></div>}
            <div className="row"><b>Total</b><b><Euros n={fortune} /></b></div></div></section>
      </div>
      {passe.length > 0 && <section className="sheet"><h2>Tous les bilans</h2><div className="list">{passe.slice().reverse().map((b) => <div className="budget" key={b.id}><div className="row"><b>Bilan {deMois(b.fin)}</b><Euros n={b.recettes - b.depenses} plus /></div>
        <p className="soft">Récoltes {euros(b.recettes)}, Tributs {euros(b.depenses)}, Trésor {euros(b.fortune)}{b.maison !== 0 && <>. Achat de la maison, compté à part : {euros(b.maison)}</>}</p></div>)}</div></section>}
    </div>
  )
}
