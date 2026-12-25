'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { abandonnerConseil, ajusterEcart, allerEtape, classer, importerReleve, ouvrirConseil, passerReleve, repartir, rouvrir, saisirSolde, sceller, toutEstJuste } from '@/lib/actions'
import { partager } from '@/lib/calcul'
import type { Compte, Conseil, Operation, Releve } from '@/lib/etat'
import { dateCourte, dateFr, euros, periode } from '@/lib/outils'
import { Titre } from './dessins'
import { Euros, Message, Montant, useAction } from './base'

const TITRES = ['Les relevés', 'Les bourses', 'Les catégories', 'Les virements internes', 'Le partage du Butin', 'Le sceau']

export function OuvrirConseil({ debut, jour, dernier }: { debut: string; jour: string; dernier: { periode: string; butin: number; fortune: number } | null }) {
  const [fin, setFin] = useState(jour)
  const { occupe, reponse, lancer } = useAction()
  const tot = jour <= debut
  return (
    <div className="wrap">
      <section className="sheet enlumine narrow">
        <Titre titre="Le Conseil du Trésor" sous="Le bilan à deux" sujet="conseil" />
        {tot ? <p>Le Fief est à jour au {dateFr(debut, true)}. Le prochain Conseil pourra s’ouvrir dès demain.</p> : <>
          <label className="ligne"><span className="large">Bilan du {dateFr(debut, true)} au</span><input type="date" min={debut} max={jour} value={fin} onChange={(e) => setFin(e.target.value)} /></label>
          <p className="soft">Gardez sous la main le fichier OFX de chaque compte courant et le solde de vos bourses.</p>
          <button className="go" disabled={occupe} onClick={() => lancer(() => ouvrirConseil(fin))}>Ouvrir le Conseil</button></>}
        <Message r={reponse} />
      </section>
      {dernier && <section className="sheet narrow">
        <div><h2>Le dernier bilan est scellé</h2><p className="soft">Bilan {dernier.periode}</p></div>
        <div className="list"><div className="row"><span>{dernier.butin < 0 ? 'Puisé dans les coffres' : 'Butin réparti'}</span><Euros n={dernier.butin} plus /></div><div className="row"><span>Trésor après le Conseil</span><b><Euros n={dernier.fortune} /></b></div></div>
        <div className="row"><button disabled={occupe} onClick={() => lancer(rouvrir)}>Rouvrir ce bilan</button><Link className="btn" href="/">Voir le Trésor</Link></div>
      </section>}
    </div>
  )
}

export function DeroulerConseil({ c, fortuneAvant }: { c: Conseil; fortuneAvant: number }) {
  const etape = c.bilan.etape
  const { occupe, reponse, lancer, effacer } = useAction()
  const [parts, setParts] = useState(() => Object.fromEntries(c.coffres.map((x) => [x.id, x.pourcentage])))
  useEffect(() => { window.scrollTo(0, 0) }, [etape])
  useEffect(effacer, [c, effacer])
  const aller = (n: number) => lancer(() => (etape === 4 ? repartir(parts, n) : allerEtape(n)))
  const abandonner = () => { if (confirm('Abandonner ce Conseil ? Les relevés déposés et les choix de ce bilan seront effacés.')) lancer(abandonnerConseil) }

  return (
    <div className="wrap">
      <section className={'sheet enlumine narrow' + (occupe ? ' occupe' : '')} aria-busy={occupe}>
        <Titre titre="Le Conseil du Trésor" sous={`Bilan ${periode(c.bilan.debut, c.bilan.fin)}`} sujet="conseil" />
        <div className="steps" role="img" aria-label={`Étape ${etape + 1} sur 6`}>{TITRES.map((t, i) => <i key={t} className={i <= etape ? 'on' : ''} />)}</div>
        <h2>{TITRES[etape]}</h2>
        {etape === 0 && <Releves c={c} />}
        {etape === 1 && <Bourses c={c} />}
        {etape === 2 && <Categories c={c} />}
        {etape === 3 && <Virements c={c} />}
        {etape === 4 && <Partage c={c} parts={parts} setParts={setParts} />}
        {etape === 5 && <Sceau c={c} avant={fortuneAvant} occupe={occupe} sceller={() => lancer(sceller)} />}
        <Message r={reponse} />
        <div className="row">
          {etape ? <button disabled={occupe} onClick={() => aller(etape - 1)}>Retour</button> : <button disabled={occupe} onClick={abandonner}>Abandonner</button>}
          {etape < 5 && <button className="go" onClick={() => aller(etape + 1)}>Continuer</button>}
        </div>
      </section>
    </div>
  )
}

function Releves({ c }: { c: Conseil }) {
  return <><p>Déposez le fichier OFX de chaque compte courant. Il peut commencer plus tôt que le bilan : le Fief écarte ce qu’il connaît déjà.</p>
    {c.comptes.filter((x) => x.type === 'courant').map((x) => <Depot key={x.id} compte={x} releve={c.releves.find((r) => r.compteId === x.id)} attendu={c.calcul.attendu[x.id]} />)}</>
}

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`

function Depot({ compte, releve, attendu }: { compte: Compte; releve?: Releve; attendu: number }) {
  const { occupe, reponse, lancer } = useAction()
  const [fichier, setFichier] = useState<File | null>(null)
  const envoyer = (f: File, choix = '') => {
    const d = new FormData()
    d.set('fichier', f); d.set('compte', String(compte.id)); d.set('releve', choix)
    setFichier(f)
    lancer(() => importerReleve(d))
  }
  const passe = releve && !releve.lues && !releve.connues && !releve.reportees && releve.soldeBanque === null
  const ecart = releve?.soldeBanque != null ? releve.soldeBanque - attendu : 0
  return (
    <div className="budget">
      <label className={'drop' + (releve && !passe ? ' ok' : '') + (occupe ? ' occupe' : '')}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) envoyer(f) }}>
        <input type="file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) envoyer(f) }} />
        <svg width="34" height="40" viewBox="0 0 34 40" aria-hidden><path d="M3 2h20l8 8v28H3z" fill="#fbf1d3" stroke="#69552f" strokeWidth="2" /><path d="M9 16h16M9 22h16M9 28h10" stroke="#69552f" strokeWidth="2" /></svg>
        <span><b>{compte.nom}</b><br /><span className="soft">
          {occupe ? 'Lecture en cours…' : !releve ? 'Choisir le fichier OFX' : passe ? 'Pas de relevé pour ce bilan. Toucher pour en ajouter un.'
            : <>{pluriel(releve.lues, 'opération lue', 'opérations lues')}{releve.connues ? `, ${pluriel(releve.connues, 'déjà connue', 'déjà connues')}` : ''}{releve.reportees ? `, ${pluriel(releve.reportees, 'gardée', 'gardées')} pour le prochain bilan` : ''}</>}
        </span></span>
      </label>
      {!releve && !occupe && <div><button onClick={() => lancer(() => passerReleve(compte.id))}>Continuer sans ce relevé</button></div>}
      {reponse.choix && fichier && <div className="forge"><b>Ce fichier contient plusieurs comptes. Lequel est {compte.nom} ?</b>{reponse.choix.map((x) => <button key={x.cle} onClick={() => envoyer(fichier, x.cle)}>{x.nom}</button>)}</div>}
      {ecart !== 0 && <div className="forge"><p>La banque annonce {euros(releve!.soldeBanque!)}, le Fief compte {euros(attendu)}. Il y a un écart de {euros(Math.abs(ecart))}. Vérifiez que le relevé couvre toute la période.</p>
        <div><button disabled={occupe} onClick={() => lancer(() => ajusterEcart(compte.id))}>Ajouter l’écart comme opération</button></div></div>}
      <Message r={reponse} />
    </div>
  )
}

function Bourses({ c }: { c: Conseil }) {
  const { reponse, lancer } = useAction()
  const bourses = c.comptes.filter((x) => x.type === 'saisi'), livrets = c.comptes.filter((x) => x.type === 'livret')
  const ligne = (x: Conseil['comptes'][number]) => {
    const attendu = c.calcul.attendu[x.id], ecart = x.saisi === null ? 0 : x.saisi - attendu
    return <div key={x.id}>
      <div className="row"><label htmlFor={`solde${x.id}`}><b>{x.nom}</b><br /><span className="soft">Dernier bilan : {euros(x.solde)}</span></label>
        <Montant id={`solde${x.id}`} valeur={x.saisi ?? (x.type === 'livret' ? attendu : null)} placeholder="Solde en €" change={(n) => lancer(() => saisirSolde(x.id, n))} /></div>
      <p className="soft">{x.type === 'livret' ? 'Attendu' : 'Attendu sans dépense'}, virements compris : {euros(attendu)}. {ecart < 0 ? `Le Fief compte ${euros(-ecart)} de dépenses.` : ecart > 0 ? `Le Fief compte ${euros(ecart)} de revenus.` : x.saisi !== null ? 'Aucun écart.' : ''}</p>
      {x.type === 'livret' && x.saisi !== null && <button onClick={() => lancer(() => saisirSolde(x.id, null))}>Revenir au solde calculé</button>}
    </div>
  }
  return <>{bourses.length ? <><p>Combien restait-il le {dateFr(c.bilan.fin)} ?</p><div className="list">{bourses.map(ligne)}</div></> : <p>Aucune bourse à compter.</p>}
    {livrets.length > 0 && <details open={livrets.some((x) => x.saisi !== null) || undefined}><summary>Corriger un livret, par exemple pour les intérêts</summary><div className="list">{livrets.map(ligne)}</div></details>}
    <Message r={reponse} /></>
}

function LigneOperation({ o, c, lancer }: { o: Operation; c: Conseil; lancer: ReturnType<typeof useAction>['lancer'] }) {
  const valeur = o.categorieId !== null ? `cat:${o.categorieId}` : o.coffreId !== null ? `cof:${o.coffreId}` : o.versCompteId !== null ? `cpt:${o.versCompteId}` : ''
  const options = (sens: string) => c.categories.filter((x) => x.sens === sens).map((x) => <option key={x.id} value={`cat:${x.id}`}>{x.nom}</option>)
  const depenses = <optgroup key="d" label={o.montant > 0 ? 'Remboursement d’une dépense' : 'Tributs'}>{options('depense')}</optgroup>, revenus = <optgroup key="r" label="Revenus">{options('revenu')}</optgroup>
  return (
    <div className="tx">
      <span>{o.libelle}<br /><span className="soft">{dateCourte(o.date)}, {c.comptes.find((x) => x.id === o.compteId)?.nom}</span></span><b><Euros n={o.montant} plus /></b>
      <select key={valeur} defaultValue={valeur} aria-label={`Catégorie de ${o.libelle}`} onChange={(e) => { const v = e.target.value; lancer(() => classer(o.id, v)) }}>
        {!valeur && <option value="" disabled>À choisir</option>}
        {o.montant > 0 ? [revenus, depenses] : [depenses]}
        <optgroup label={o.montant > 0 ? 'Rendu à un coffre' : 'Payé par un coffre'}>{c.coffres.map((x) => <option key={x.id} value={`cof:${x.id}`}>{x.nom}</option>)}</optgroup>
        <optgroup label={o.montant > 0 ? 'Virement venant de' : 'Virement vers'}>{c.comptes.filter((x) => x.id !== o.compteId).map((x) => <option key={x.id} value={`cpt:${x.id}`}>{x.nom}</option>)}</optgroup>
      </select>
    </div>
  )
}

function Categories({ c }: { c: Conseil }) {
  const { reponse, lancer } = useAction()
  const lignes = c.operations.filter((o) => o.versCompteId === null), doute = lignes.filter((o) => !o.verifiee), sures = lignes.filter((o) => o.verifiee)
  return <>
    {doute.length ? <><div className="row"><h3>À vérifier ({doute.length})</h3><button onClick={() => lancer(toutEstJuste)}>Tout est juste</button></div><div className="list">{doute.map((o) => <LigneOperation key={o.id} {...{ o, c, lancer }} />)}</div></>
      : <p className="bon">Tout est vérifié. Vos choix serviront au prochain Conseil.</p>}
    {sures.length > 0 && <><h3>Reconnues par le Fief</h3><div className="list">{sures.map((o) => <LigneOperation key={o.id} {...{ o, c, lancer }} />)}</div></>}
    <Message r={reponse} /></>
}

function Virements({ c }: { c: Conseil }) {
  const { reponse, lancer } = useAction()
  const lignes = c.operations.filter((o) => o.versCompteId !== null)
  return <>
    <p>Ces virements déplacent l’argent entre vos comptes. Ils ne comptent ni comme dépense ni comme revenu.</p>
    {lignes.length ? <div className="list">{lignes.map((o) => <LigneOperation key={o.id} {...{ o, c, lancer }} />)}</div> : <p>Aucun virement interne dans ce bilan.</p>}
    {c.calcul.enChemin !== 0 && <p className="warn">{euros(Math.abs(c.calcul.enChemin))} en chemin entre vos deux comptes courants : l’autre moitié du virement arrivera avec un prochain relevé.</p>}
    <Message r={reponse} /></>
}

const borner = (n: number) => Math.max(0, Math.min(100, Math.round(n) || 0))
export const PourcentageChamp = ({ valeur, change, id }: { valeur: number; change: (n: number) => void; id?: string }) =>
  <input id={id} className="p" inputMode="numeric" autoComplete="off" value={valeur} onFocus={(e) => e.target.select()} onChange={(e) => change(borner(Number(e.target.value.replace(/\D/g, ''))))} />

function Partage({ c, parts, setParts }: { c: Conseil; parts: Record<number, number>; setParts: (p: Record<number, number>) => void }) {
  const k = c.calcul, total = c.coffres.reduce((s, x) => s + (parts[x.id] ?? 0), 0)
  const montants = partager(k.reste, c.coffres.map((x) => ({ id: x.id, pourcentage: parts[x.id] ?? 0 })))
  const changer = (id: number, p: number) => setParts({ ...parts, [id]: borner(p) })
  const premier = c.coffres[0]
  return <>
    <div className="list"><div className="row"><span>Récoltes <span className="soft">(revenus)</span></span><Euros n={k.recettes} /></div><div className="row"><span>Tributs <span className="soft">(dépenses)</span></span><Euros n={-k.depenses} /></div>
      <div className="row"><span className="tot">{k.reste < 0 ? 'À puiser' : 'Le Butin'}</span><span className="tot"><Euros n={Math.abs(k.reste)} /></span></div></div>
    <p>{k.reste < 0 ? 'Les dépenses dépassent les revenus. Choisissez dans quels coffres puiser, un seul ou plusieurs.' : 'Répartissez tout le Butin entre vos coffres.'}</p>
    <div className="list">{c.coffres.map((x) => {
      const p = parts[x.id] ?? 0, apres = x.solde + k.payeParCoffre[x.id] + montants[x.id]
      return <div className="pct" key={x.id}><label htmlFor={`part${x.id}`}><b>{x.nom}</b><br /><span className="soft"><Euros n={montants[x.id]} plus />, soit {euros(apres)} au total{apres < 0 && <b className="neg"> : pas assez dans ce coffre</b>}</span></label>
        <div className="step"><button aria-label={`Moins 5 % pour ${x.nom}`} onClick={() => changer(x.id, p - 5)}>−</button><PourcentageChamp id={`part${x.id}`} valeur={p} change={(n) => changer(x.id, n)} /><button aria-label={`Plus 5 % pour ${x.nom}`} onClick={() => changer(x.id, p + 5)}>+</button></div></div>
    })}</div>
    <div className="row"><b className={total === 100 ? 'pos' : 'neg'}>Total : {total} %{total < 100 ? `, il manque ${100 - total} %` : total > 100 ? `, ${total - 100} % de trop` : ''}</b>
      {total < 100 && premier && <button onClick={() => changer(premier.id, (parts[premier.id] ?? 0) + 100 - total)}>Mettre le reste dans {premier.nom}</button>}</div>
  </>
}

function Sceau({ c, avant, occupe, sceller }: { c: Conseil; avant: number; occupe: boolean; sceller: () => void }) {
  const k = c.calcul, coffres = Object.values(k.payeParCoffre).reduce((a, b) => a + b, 0)
  return <>
    <div className="list"><div className="row"><span>Trésor avant</span><Euros n={avant} /></div><div className="row"><span>{k.reste < 0 ? 'Puisé dans les coffres' : 'Butin réparti'}</span><Euros n={k.reste} plus /></div>
      {coffres !== 0 && <div className="row"><span>Payé par les coffres</span><Euros n={coffres} plus /></div>}
      <div className="row"><span className="tot">Trésor après</span><span className="tot"><Euros n={k.fortune} /></span></div></div>
    <p className={k.juste ? 'bon' : 'erreur'}>{k.juste ? 'Les coffres et les comptes tombent juste.' : 'Les coffres et les comptes ne tombent pas juste.'}</p>
    <button className="seal" disabled={occupe || !k.juste} onClick={sceller}>Apposer<br />le sceau</button>
  </>
}
