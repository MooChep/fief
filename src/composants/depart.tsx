'use client'

import { useState } from 'react'
import { analyser, fonder, type Analyse, type Depart } from '@/lib/actions'
import { dateFr, euros, moisFr } from '@/lib/outils'
import { partager } from '@/lib/calcul'
import { Titre } from './dessins'
import { Message, Montant, useAction } from './base'
import { PourcentageChamp } from './conseil'
import { DemanderNom } from './nom'
import { Deposer, formulaire, pluriel } from './releves'

const cleFichier = (f: File) => `${f.name}|${f.size}|${f.lastModified}`

export function AssistantDepart({ initial }: { initial: Depart }) {
  const [d, setD] = useState(initial)
  const [cle, setCle] = useState(0)
  const { occupe, reponse, lancer } = useAction()
  const [fichiers, setFichiers] = useState<File[]>([])
  const [lu, setLu] = useState<Analyse | null>(null)
  const lire = (liste: File[]) => lancer(async () => {
    const a = liste.length ? await analyser(formulaire(liste)) : null
    setFichiers(liste)
    setLu(a)
  })
  const deposer = (neufs: File[]) => { const connus = new Set(fichiers.map(cleFichier)); lire([...fichiers, ...neufs.filter((f) => !connus.has(cleFichier(f)))]) }
  const envoyer = () => { const f = formulaire(fichiers); f.set('depart', JSON.stringify(d)); return fonder(f) }
  type Liste = 'comptes' | 'coffres' | 'preteurs'
  const modifier = (l: Liste, i: number, v: object) => setD((x) => ({ ...x, [l]: x[l].map((e, j) => (j === i ? { ...e, ...v } : e)) }))
  const ajouter = (l: Liste, v: object) => setD((x) => ({ ...x, [l]: [...x[l], v] }))
  const retirer = (l: Liste, i: number) => { setD((x) => ({ ...x, [l]: x[l].filter((_, j) => j !== i) })); setCle(cle + 1) }
  const trouves = lu?.comptes ?? [], pret = trouves.length > 0 && !lu!.erreurs.length
  const fortune = [...trouves, ...d.comptes].reduce((s, c) => s + c.solde, 0), total = d.coffres.reduce((s, c) => s + c.pourcentage, 0)
  const parts = partager(Math.max(0, fortune), d.coffres.map((c, id) => ({ id, pourcentage: c.pourcentage })))
  const croix = (l: Liste, i: number, nom: string) => <button className="croix" type="button" onClick={() => retirer(l, i)} aria-label={`Retirer ${nom || 'cette ligne'}`}>×</button>

  return (
    <div className={'two narrow' + (occupe ? ' occupe' : '')} style={{ gridTemplateColumns: 'minmax(0,1fr)' }} key={cle}>
      <section className="sheet enlumine">
        <Titre titre="Le point de départ" sous="Vous ne remplissez cette page qu’une seule fois. Ensuite, tout passe par les relevés." sujet="sablier" />
      </section>

      <section className="sheet">
        <div><h2>1. Vos relevés</h2><p className="soft">Déposez d’un coup tous vos relevés PDF, de toutes vos banques et de tous les mois à rattraper. Le Fief part des soldes écrits au début des plus anciens.</p></div>
        <Deposer titre={fichiers.length ? 'Ajouter des relevés' : 'Déposer vos relevés PDF'} texte="Tous ensemble, dans n’importe quel ordre" ok={pret} occupe={occupe} envoyer={deposer} />
        {lu && lu.erreurs.length > 0 && <div role="alert">{lu.erreurs.map((e) => <p className="erreur" key={e}>{e}</p>)}</div>}
        {lu && lu.mois.length > 0 && <p className="bon">{pluriel(lu.mois.length, 'mois trouvé', 'mois trouvés')} : {lu.mois.map((m) => moisFr(m)).join(', ')}.</p>}
        {fichiers.length > 0 && <details open={!!lu?.erreurs.length || undefined}><summary>{pluriel(fichiers.length, 'fichier déposé', 'fichiers déposés')}</summary><div className="list">{fichiers.map((f) => <div className="ligne" key={cleFichier(f)}><span className="large" style={{ overflowWrap: 'anywhere' }}>{f.name}</span><button className="croix" type="button" disabled={occupe} onClick={() => lire(fichiers.filter((x) => x !== f))} aria-label={`Retirer ${f.name}`}>×</button></div>)}</div></details>}
      </section>

      <section className="sheet">
        <div><h2>2. Vos comptes</h2><p className="soft">Ceux des relevés sont déjà remplis, vous pouvez seulement changer leur nom.</p></div>
        {trouves.length > 0 && <div className="list">{trouves.map((c) => (
          <div className="ligne" key={c.numero}>
            <label className="large">Nom<input type="text" maxLength={80} value={d.noms[c.numero] ?? c.nom} onChange={(e) => setD({ ...d, noms: { ...d.noms, [c.numero]: e.target.value } })} /></label>
            <b>{euros(c.solde)}</b>
            <span className="soft" style={{ flexBasis: '100%' }}>Solde au {dateFr(c.date, true)}{c.detail ? '' : '. Le relevé ne donne que ce solde, sans les opérations'}</span>
          </div>))}</div>}
        <div><h3>Sans relevé</h3><p className="soft">Revolut, les espèces et le reste se comptent à la main à chaque Conseil. Indiquez leur solde {trouves.length ? `vers le ${dateFr(trouves[0].date)}` : 'à la date du premier relevé'}.</p></div>
        <div className="list">{d.comptes.map((c, i) => (
          <div className="ligne" key={i}>
            <label className="large">Nom<input type="text" maxLength={80} value={c.nom} onChange={(e) => modifier('comptes', i, { nom: e.target.value })} /></label>
            <label>Solde en €<Montant valeur={c.solde} change={(n) => modifier('comptes', i, { solde: n })} /></label>{croix('comptes', i, c.nom)}
          </div>))}</div>
        <div className="row"><button type="button" onClick={() => ajouter('comptes', { nom: '', type: 'saisi', solde: 0 })}>Ajouter un compte sans relevé</button><b>Trésor : {euros(fortune)}</b></div>
      </section>

      <section className="sheet">
        <div><h2>3. Vos coffres</h2><p className="soft">Un coffre par projet. Les pourcentages partagent tout le Trésor actuel, puis le Butin de chaque mois.</p></div>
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
        <div><h2>4. Le prêt de la maison</h2><p className="soft">Laissez vide si vous n’en avez pas. Les personnes qui ont le même tour sont payées en même temps, à parts égales.</p></div>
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
        {!pret && <p className="warn">Déposez d’abord vos relevés, tout en haut de la page.</p>}
        <button className="go" type="button" disabled={occupe || !pret} onClick={() => lancer(envoyer)}>Fonder le Fief</button>
      </section>
    </div>
  )
}
