'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { abandonnerConseil, allerEtape, classer, ouvrirSansReleve, recommencer, repartir, rouvrir, saisirSolde, sceller, toutEstJuste } from '@/lib/actions'
import { partager } from '@/lib/calcul'
import type { Conseil, Operation } from '@/lib/etat'
import { dateCourte, dateFr, euros, moisCourt, deMois, moisFr } from '@/lib/outils'
import { Titre } from './dessins'
import { Euros, Message, Montant, useAction } from './base'
import { lisible } from './libelle'
import { DeposerReleves, pluriel, Releves } from './releves'
import { traduit } from './saisie'

const TITRES = ['Les relevés', 'Les bourses', 'Les catégories', 'Les virements internes', 'Le partage du Butin', 'Le sceau']
const CLAIR = ['', 'Revolut et espèces', '', '', 'où va l’épargne', 'tout valider']

export const Losanges = ({ etape, total }: { etape: number; total: number }) =>
  <div className="steps" role="img" aria-label={`Étape ${etape + 1} sur ${total}`}>{Array.from({ length: total }, (_, i) => <i key={i} className={i <= etape ? 'on' : ''} />)}</div>
/** Traduction d'un titre, visible seulement avec le mode d'adaptation. */
export const EnClair = ({ c, texte }: { c: Conseil; texte: string }) => (c.adaptation && texte ? <p className="soft">En clair : {texte}</p> : null)

export function OuvrirConseil({ attendus, prochain, dernier }: { attendus: string[]; prochain: string; dernier: { mois: string; butin: number; fortune: number } | null }) {
  const { occupe, reponse, lancer } = useAction()
  return (
    <div className="wrap">
      <section className="sheet enlumine narrow">
        <Titre titre="Le Conseil du Trésor" sous="Le bilan à deux" sujet="conseil" />
        {attendus.length > 1 ? <><h2>{attendus.length} mois à rattraper</h2><p>Déposez en une seule fois tous vos relevés, {deMois(attendus[0])} à {moisFr(attendus[attendus.length - 1])}. Vous partagerez ensuite le Butin mois par mois.</p>
          <div className="mois">{attendus.map((m) => <span key={m}>{moisCourt(m)}</span>)}</div></>
          : <p>{attendus.length ? <>Déposez les relevés <b>{deMois(attendus[0])}</b> de toutes vos banques.</> : <>Le Fief est à jour. Les prochains relevés attendus sont ceux <b>{deMois(prochain)}</b>.</>}</p>}
        <DeposerReleves />
        {attendus.length > 0 && <details><summary>Commencer sans relevé</summary><div className="forge"><p>Ouvre le bilan {deMois(attendus[0])} pour tout saisir à la main.</p><div><button disabled={occupe} onClick={() => lancer(ouvrirSansReleve)}>Ouvrir le Conseil</button></div></div></details>}
        <Message r={reponse} />
      </section>
      {dernier && <section className="sheet narrow">
        <div><h2>Le dernier bilan est scellé</h2><p className="soft">Bilan {dernier.mois}</p></div>
        <div className="list"><div className="row"><span>{dernier.butin < 0 ? 'Puisé dans les coffres' : 'Butin réparti'}</span><Euros n={dernier.butin} plus /></div><div className="row"><span>Trésor après le Conseil</span><b><Euros n={dernier.fortune} /></b></div></div>
        <div className="row"><button disabled={occupe} onClick={() => lancer(rouvrir)}>Rouvrir ce bilan</button><Link className="btn" href="/">Voir le Trésor</Link></div>
      </section>}
    </div>
  )
}

/** Les imports faits avant les relevés PDF ne peuvent pas être continués. */
export function RepartirDeZero() {
  return <div className="wrap"><section className="sheet enlumine narrow"><Titre titre="Le Conseil du Trésor" sous="Les relevés PDF arrivent" sujet="conseil" />
    <p>Le Fief lit maintenant les relevés PDF de vos banques. Il faut repartir du point de départ : les comptes, les imports et les bilans sont effacés. Vos coffres, vos catégories, le prêt et vos deux accès restent.</p><EffacerImports /></section></div>
}

export function EffacerImports() {
  const { occupe, reponse, lancer } = useAction()
  const [mot, setMot] = useState('')
  return <><p className="soft">Une copie complète est gardée dans le dossier « donnees/sauvegardes ».</p>
    <label className="champ">Écrivez « recommencer » pour confirmer<input type="text" value={mot} onChange={(e) => setMot(e.target.value)} /></label>
    <div><button className="go" disabled={occupe || mot.trim().toLowerCase() !== 'recommencer'} onClick={() => lancer(() => recommencer(mot))}>Effacer et recommencer</button></div><Message r={reponse} /></>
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
        <Titre titre="Le Conseil du Trésor" sous={`Bilan ${deMois(c.bilan.fin)}`} sujet="conseil" />
        <Losanges etape={etape} total={6} />
        <div><h2>{TITRES[etape]}</h2><EnClair c={c} texte={CLAIR[etape]} /></div>
        {etape === 0 && <Releves conseils={[c]} />}
        {etape === 1 && <Bourses c={c} />}
        {etape === 2 && <Categories conseils={[c]} />}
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

function Bourses({ c }: { c: Conseil }) {
  const { reponse, lancer } = useAction()
  const bourses = c.comptes.filter((x) => x.type === 'saisi'), livrets = c.comptes.filter((x) => x.type === 'livret' && !x.numero)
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
    {livrets.length > 0 && <details open={livrets.some((x) => x.saisi !== null) || undefined}><summary>Corriger un livret sans relevé, par exemple pour les intérêts</summary><div className="list">{livrets.map(ligne)}</div></details>}
    <Message r={reponse} /></>
}

/** Une opération, ou toutes celles d'un même commerçant. */
function LigneOperation({ groupe, c, lancer, separer }: { groupe: Operation[]; c: Conseil; lancer: ReturnType<typeof useAction>['lancer']; separer?: () => void }) {
  const o = groupe[0], total = groupe.reduce((s, x) => s + x.montant, 0)
  const valeurDe = (x: Operation) => x.categorieId !== null ? `cat:${x.categorieId}` : x.coffreId !== null ? `cof:${x.coffreId}` : x.versCompteId !== null ? `cpt:${x.versCompteId}` : ''
  const valeur = groupe.every((x) => valeurDe(x) === valeurDe(o)) ? valeurDe(o) : ''
  const options = (sens: string) => c.categories.filter((x) => x.sens === sens && x.role !== 'maison').map((x) => <option key={x.id} value={`cat:${x.id}`}>{traduit(c, x.nom, x.description)}</option>)
  const depenses = <optgroup key="d" label={o.montant > 0 ? 'Remboursement d’une dépense' : 'Tributs'}>{options('depense')}</optgroup>, revenus = <optgroup key="r" label="Revenus">{options('revenu')}</optgroup>
  const maison = c.categories.find((x) => x.role === 'maison')
  return (
    <div className="tx">
      <span>{lisible(o.libelle)}<br /><span className="soft">{groupe.length > 1 ? `${groupe.length} opérations du ${dateCourte(o.date)} au ${dateCourte(groupe[groupe.length - 1].date)}` : dateCourte(o.date)}, {c.comptes.find((x) => x.id === o.compteId)?.nom}{groupe.some((x) => x.retenue) && <>, <b className="pos">retenu de vos choix</b></>}{separer && <><br /><button className="lien" onClick={separer}>Séparer ces {groupe.length} opérations</button></>}</span></span><b><Euros n={total} plus /></b>
      <select key={valeur} defaultValue={valeur} aria-label={`Catégorie de ${o.libelle}`} onChange={(e) => { const v = e.target.value; lancer(() => classer(groupe.map((x) => x.id), v)) }}>
        {!valeur && <option value="" disabled>À choisir</option>}
        {o.montant > 0 ? [revenus, depenses] : [depenses]}
        {maison && <optgroup label="À part du budget"><option value={`cat:${maison.id}`}>{traduit(c, maison.nom, 'achat de la maison')}</option></optgroup>}
        <optgroup label={o.montant > 0 ? 'Rendu à un coffre' : 'Payé par un coffre'}>{c.coffres.map((x) => <option key={x.id} value={`cof:${x.id}`}>{x.nom}</option>)}</optgroup>
        <optgroup label={o.montant > 0 ? 'Virement venant de' : 'Virement vers'}>{c.comptes.filter((x) => x.id !== o.compteId).map((x) => <option key={x.id} value={`cpt:${x.id}`}>{x.nom}</option>)}</optgroup>
      </select>
    </div>
  )
}

function grouper(operations: Operation[], separes: Set<string>) {
  const groupes = new Map<string, Operation[]>()
  for (const o of operations) {
    const cle = separes.has(o.groupe) ? String(o.id) : o.groupe
    groupes.set(cle, [...(groupes.get(cle) ?? []), o])
  }
  return [...groupes.values()]
}

export function Categories({ conseils }: { conseils: Conseil[] }) {
  const { reponse, lancer } = useAction()
  const [separes, setSepares] = useState(new Set<string>())
  const c = conseils[0], plusieurs = conseils.length > 1, toutes = conseils.flatMap((x) => x.operations)
  const ranger = (l: Operation[]) => grouper(l, separes).map((g) => <LigneOperation key={g[0].id} groupe={g} {...{ c, lancer }} separer={g.length > 1 ? () => setSepares(new Set([...separes, g[0].groupe])) : undefined} />)
  const lignes = toutes.filter((o) => o.versCompteId === null), doute = ranger(lignes.filter((o) => !o.verifiee)), sures = ranger(lignes.filter((o) => o.verifiee)), virements = plusieurs ? ranger(toutes.filter((o) => o.versCompteId !== null)) : []
  const retenues = lignes.filter((o) => o.retenue).length
  return <>
    {retenues > 0 && <p><b>{pluriel(retenues, 'opération classée', 'opérations classées')} grâce à vos choix passés.</b></p>}
    {doute.length ? <><p className="soft">Un seul choix par commerçant suffit{plusieurs ? ' pour tous les mois' : ''}. Le Fief retient chaque choix : la liste raccourcit de mois en mois.</p>
      <div className="row"><h3>À vérifier ({doute.length})</h3><button onClick={() => lancer(toutEstJuste)}>Tout est juste</button></div><div className="list">{doute}</div></>
      : <p className="bon">Tout est vérifié. Vos choix serviront au prochain Conseil.</p>}
    {sures.length > 0 && <details><summary>Reconnues par le Fief ({sures.length})</summary><div className="list">{sures}</div></details>}
    {virements.length > 0 && <details><summary>Virements entre vos comptes ({virements.length})</summary><div className="list">{virements}</div></details>}
    <Message r={reponse} /></>
}

function Virements({ c }: { c: Conseil }) {
  const { reponse, lancer } = useAction()
  const lignes = c.operations.filter((o) => o.versCompteId !== null)
  return <>
    <p>Ces virements déplacent l’argent entre vos comptes. Ils ne comptent ni comme dépense ni comme revenu.</p>
    {lignes.length ? <div className="list">{lignes.map((o) => <LigneOperation key={o.id} groupe={[o]} {...{ c, lancer }} />)}</div> : <p>Aucun virement interne dans ce bilan.</p>}
    {c.calcul.enChemin !== 0 && <p className="warn">{euros(Math.abs(c.calcul.enChemin))} en chemin entre deux de vos comptes : l’autre moitié du virement arrivera avec un prochain relevé.</p>}
    <Message r={reponse} /></>
}

const borner = (n: number) => Math.max(0, Math.min(100, Math.round(n) || 0))
export const PourcentageChamp = ({ valeur, change, id }: { valeur: number; change: (n: number) => void; id?: string }) =>
  <input id={id} className="p" inputMode="numeric" autoComplete="off" value={valeur} onFocus={(e) => e.target.select()} onChange={(e) => change(borner(Number(e.target.value.replace(/\D/g, ''))))} />

export const sommeParts = (c: Conseil, parts: Record<number, number>) => c.coffres.reduce((s, x) => s + (parts[x.id] ?? 0), 0)

export function Partage({ c, parts, setParts }: { c: Conseil; parts: Record<number, number>; setParts: (p: Record<number, number>) => void }) {
  const k = c.calcul, total = sommeParts(c, parts)
  const montants = partager(k.reste, c.coffres.map((x) => ({ id: x.id, pourcentage: parts[x.id] ?? 0 })))
  const changer = (id: number, p: number) => setParts({ ...parts, [id]: borner(p) })
  const premier = c.coffres[0]
  return <>
    <div className="list"><div className="row"><span>{traduit(c, 'Récoltes', 'revenus')}</span><Euros n={k.recettes} /></div><div className="row"><span>{traduit(c, 'Tributs', 'dépenses')}</span><Euros n={-k.depenses} /></div>
      {k.maison !== 0 && <div className="row serre"><span>Achat de la maison <span className="soft">(compté à part)</span></span><Euros n={k.maison} plus /></div>}
      <div className="row"><span className="tot">{k.reste < 0 ? 'À puiser' : 'Le Butin'}</span><span className="tot"><Euros n={Math.abs(k.reste)} /></span></div></div>
    <p>{k.reste < 0 ? k.maison < 0 && k.recettes >= k.depenses ? 'L’achat de la maison dépasse ce qui restait. Choisissez dans quels coffres puiser, un seul ou plusieurs.' : 'Les dépenses dépassent les revenus. Choisissez dans quels coffres puiser, un seul ou plusieurs.' : `Répartissez tout ${traduit(c, 'le Butin', 'ce qui reste')} entre vos coffres.`}</p>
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
