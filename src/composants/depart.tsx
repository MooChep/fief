'use client'

import { useState } from 'react'
import { fonder, type Depart } from '@/lib/actions'
import { euros } from '@/lib/outils'
import { partager } from '@/lib/calcul'
import { Titre } from './dessins'
import { Message, Montant, useAction } from './base'
import { PourcentageChamp } from './conseil'
import { DemanderNom } from './nom'

const TYPES = { courant: 'Compte courant (OFX)', livret: 'Livret (sans OFX)', saisi: 'Bourse (sans OFX)' }

export function AssistantDepart({ initial, jour }: { initial: Depart; jour: string }) {
  const [d, setD] = useState(initial)
  const [cle, setCle] = useState(0)
  const { occupe, reponse, lancer } = useAction()
  type Liste = 'comptes' | 'coffres' | 'preteurs'
  const modifier = (l: Liste, i: number, v: object) => setD((x) => ({ ...x, [l]: x[l].map((e, j) => (j === i ? { ...e, ...v } : e)) }))
  const ajouter = (l: Liste, v: object) => setD((x) => ({ ...x, [l]: [...x[l], v] }))
  const retirer = (l: Liste, i: number) => { setD((x) => ({ ...x, [l]: x[l].filter((_, j) => j !== i) })); setCle(cle + 1) }
  const fortune = d.comptes.reduce((s, c) => s + c.solde, 0), total = d.coffres.reduce((s, c) => s + c.pourcentage, 0)
  const parts = partager(Math.max(0, fortune), d.coffres.map((c, id) => ({ id, pourcentage: c.pourcentage })))
  const croix = (l: Liste, i: number, nom: string) => <button className="croix" type="button" onClick={() => retirer(l, i)} aria-label={`Retirer ${nom || 'cette ligne'}`}>×</button>

  return (
    <div className={'two narrow' + (occupe ? ' occupe' : '')} style={{ gridTemplateColumns: 'minmax(0,1fr)' }} key={cle}>
      <section className="sheet enlumine">
        <Titre titre="Le point de départ" sous="Vous ne remplissez cette page qu’une seule fois. Ensuite, tout passe par les relevés." sujet="sablier" />
        <label className="ligne"><span className="large">Soldes relevés le</span><input type="date" max={jour} value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} /></label>
        <p className="soft">Notez tous les soldes à la fin de cette même journée. Les périodes commenceront le lendemain, puis se suivront de mois en mois. Vous pourrez rattraper tous les mois déjà passés en une seule fois.</p>
      </section>

      <section className="sheet">
        <div><h2>1. Vos comptes</h2><p className="soft">Un compte courant se lit avec ses relevés. Une bourse, comme Revolut ou les espèces, se compte à la main à chaque Conseil.</p></div>
        <div className="list">{d.comptes.map((c, i) => (
          <div className="ligne" key={i}>
            <label className="large">Nom<input type="text" maxLength={80} value={c.nom} onChange={(e) => modifier('comptes', i, { nom: e.target.value })} /></label>
            <label className="large">Genre<select value={c.type} onChange={(e) => modifier('comptes', i, { type: e.target.value })}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>Solde en €<Montant valeur={c.solde} change={(n) => modifier('comptes', i, { solde: n })} /></label>{croix('comptes', i, c.nom)}
          </div>))}</div>
        <div className="row"><button type="button" onClick={() => ajouter('comptes', { nom: '', type: 'livret', solde: 0 })}>Ajouter un compte</button><b>Trésor : {euros(fortune)}</b></div>
      </section>

      <section className="sheet">
        <div><h2>2. Vos coffres</h2><p className="soft">Un coffre par projet. Les pourcentages partagent tout le Trésor actuel, puis le Butin de chaque période.</p></div>
        <div className="list">{d.coffres.map((c, i) => (
          <div className="ligne" key={i}>
            <label className="large">Nom<input type="text" maxLength={80} value={c.nom} onChange={(e) => modifier('coffres', i, { nom: e.target.value })} /></label>
            <label>Objectif en €<Montant valeur={c.objectif} change={(n) => modifier('coffres', i, { objectif: Math.max(0, n) })} /></label>
            <label>Part en %<PourcentageChamp valeur={c.pourcentage} change={(p) => modifier('coffres', i, { pourcentage: p })} /></label>{croix('coffres', i, c.nom)}
            <span className="soft" style={{ flexBasis: '100%' }}>Reçoit {euros(parts[i])} au départ{c.objectif ? '' : ', sans objectif'}</span>
          </div>))}</div>
        <div className="row"><button type="button" onClick={() => ajouter('coffres', { nom: '', objectif: 0, pourcentage: 0 })}>Ajouter un coffre</button>
          <b className={total === 100 ? 'pos' : 'neg'}>Total : {total} %</b></div>
        <DemanderNom />
      </section>

      <section className="sheet">
        <div><h2>3. Le prêt de la maison</h2><p className="soft">Laissez vide si vous n’en avez pas. Les personnes qui ont le même tour sont payées en même temps, à parts égales.</p></div>
        <div className="list">{d.preteurs.map((p, i) => (
          <div className="ligne" key={i}>
            <label className="large">Nom<input type="text" maxLength={80} value={p.nom} onChange={(e) => modifier('preteurs', i, { nom: e.target.value })} /></label>
            <label>Prêté en €<Montant valeur={p.montant} change={(n) => modifier('preteurs', i, { montant: n })} /></label>
            <label>Tour<input className="p" type="number" min={1} max={99} value={p.rang || ''} onChange={(e) => modifier('preteurs', i, { rang: Number(e.target.value) })} /></label>{croix('preteurs', i, p.nom)}
          </div>))}</div>
        <div className="row"><button type="button" onClick={() => ajouter('preteurs', { nom: '', montant: 0, rang: (d.preteurs.at(-1)?.rang ?? 0) + 1 })}>Ajouter une personne</button><b>Total : {euros(d.preteurs.reduce((s, p) => s + p.montant, 0))}</b></div>
        {d.preteurs.length > 0 && <div className="ligne">
          <label>Montant par mois en €<Montant valeur={d.mensualite} change={(n) => setD({ ...d, mensualite: Math.max(0, n) })} /></label>
          <label>Premier versement<input type="month" value={d.pretDebut} onChange={(e) => setD({ ...d, pretDebut: e.target.value })} placeholder="2027-01" /></label></div>}
        <Message r={reponse} />
        <button className="go" type="button" disabled={occupe} onClick={() => lancer(() => fonder(d))}>Fonder le Fief</button>
      </section>
    </div>
  )
}
