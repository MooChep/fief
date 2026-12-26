'use client'

import { useEffect, useState } from 'react'
import { abandonnerConseil, allerEtapeRattrapage, repartirPeriode, saisirSolde, sceller } from '@/lib/actions'
import type { Conseil } from '@/lib/etat'
import { dateAbregee, dateFr, euros, periode, plusJours } from '@/lib/outils'
import { Titre } from './dessins'
import { Euros, Message, Montant, useAction } from './base'
import { Categories, Depot, EnClair, Losanges, Partage, sommeParts } from './conseil'

const TITRES = ['Tous les relevés d’un coup', 'Les catégories', 'Les bourses', 'Le partage, mois par mois', 'Les sceaux']
const CLAIR = ['', '', 'Revolut et espèces', 'où va l’épargne', 'tout valider']

/** Plusieurs périodes passées, importées et partagées en une fois. */
export function Rattrapage({ conseils, etape }: { conseils: Conseil[]; etape: number }) {
  const { occupe, reponse, lancer, effacer } = useAction()
  const dernier = conseils[conseils.length - 1], attente = conseils.findIndex((c) => !c.bilan.etape)
  const [vu, setVu] = useState(attente < 0 ? 0 : attente)
  useEffect(() => { window.scrollTo(0, 0) }, [etape, vu])
  useEffect(effacer, [conseils, effacer])
  const aller = (n: number) => lancer(() => allerEtapeRattrapage(n))
  const abandonner = () => { if (confirm('Abandonner ce rattrapage ? Les relevés déposés et tous les choix de ces périodes seront effacés.')) lancer(abandonnerConseil) }
  const validees = conseils.filter((c) => c.bilan.etape).length
  return (
    <div className="wrap"><section className={'sheet enlumine narrow' + (occupe ? ' occupe' : '')} aria-busy={occupe}>
      <Titre titre="Le Grand Rattrapage" sous={periode(conseils[0].bilan.debut, dernier.bilan.fin).replace(/^d/, 'D')} sujet="conseil" />
      <Losanges etape={etape} total={5} /><div><h2>{TITRES[etape]}</h2><EnClair c={dernier} texte={CLAIR[etape]} /></div>
      {etape === 0 && <><p>Déposez un ou plusieurs fichiers OFX par compte. Le Fief range chaque opération dans la bonne période.</p>
        {dernier.comptes.filter((x) => x.type === 'courant').map((x) => <Depot key={x.id} compte={x} conseils={conseils} />)}</>}
      {etape === 1 && <Categories conseils={conseils} />}
      {etape === 2 && <BoursesFinales c={dernier} depuis={conseils[0]} />}
      {etape === 3 && <><div className="mois">{conseils.map((c, i) => <button key={c.bilan.id} aria-pressed={i === vu} className={c.bilan.etape ? 'plein' : ''} disabled={i > validees} onClick={() => setVu(i)}>{c.bilan.etape ? '✓ ' : ''}{dateAbregee(c.bilan.fin)}</button>)}</div>
        <PartagePeriode key={conseils[vu].bilan.id} c={conseils[vu]} fin={vu === conseils.length - 1} occupe={occupe} retour={() => (vu ? setVu(vu - 1) : aller(2))}
          valider={(parts, recopier) => lancer(() => repartirPeriode(conseils[vu].bilan.id, parts, recopier), () => {
            const suite = conseils.findIndex((c, i) => i !== vu && !c.bilan.etape)
            if (suite >= 0) setVu(suite)
            else aller(4)
          })} /></>}
      {etape === 4 && <><p>Relisez les bilans. Vous pouvez revenir corriger chacun d’eux.</p>
        <div className="list">{conseils.map((c, i) => <div className="row" key={c.bilan.id}><span><b>{periode(c.bilan.debut, c.bilan.fin).replace(/^d/, 'D')}</b><br /><span className="soft">{c.calcul.reste < 0 ? 'Puisé' : 'Butin'} : <Euros n={c.calcul.reste} plus />. Trésor : {euros(c.calcul.fortune)}</span></span>
          <button disabled={occupe} onClick={() => { setVu(i); aller(3) }}>Revoir</button></div>)}
          <div className="row"><span className="tot">Trésor au {dateFr(dernier.bilan.fin)}</span><span className="tot"><Euros n={dernier.calcul.fortune} /></span></div></div>
        <p className={conseils.every((c) => c.calcul.juste) ? 'bon' : 'erreur'}>{conseils.every((c) => c.calcul.juste) ? 'Les coffres et les comptes tombent juste pour toutes les périodes.' : 'Les coffres et les comptes ne tombent pas juste.'}</p>
        <button className="seal" disabled={occupe} onClick={() => lancer(sceller)}>Apposer<br />les {conseils.length} sceaux</button></>}
      <Message r={reponse} />
      {etape !== 3 && <div className="row">{etape ? <button disabled={occupe} onClick={() => aller(etape - 1)}>Retour</button> : <button disabled={occupe} onClick={abandonner}>Abandonner</button>}
        {etape < 4 && <button className="go" disabled={occupe} onClick={() => aller(etape + 1)}>Continuer</button>}</div>}
    </section></div>
  )
}

function PartagePeriode({ c, fin, occupe, retour, valider }: { c: Conseil; fin: boolean; occupe: boolean; retour: () => void; valider: (parts: Record<number, number>, recopier: boolean) => void }) {
  const [parts, setParts] = useState(() => Object.fromEntries(c.coffres.map((x) => [x.id, x.pourcentage])))
  const pret = sommeParts(c, parts) === 100
  return <><h3>Période {periode(c.bilan.debut, c.bilan.fin)}</h3><Partage c={c} parts={parts} setParts={setParts} />
    {!fin && <button disabled={occupe || !pret} onClick={() => valider(parts, true)}>Valider et garder ces parts pour les mois suivants</button>}
    <div className="row"><button disabled={occupe} onClick={retour}>Retour</button><button className="go" disabled={occupe || !pret} onClick={() => valider(parts, false)}>{fin ? 'Valider ce mois' : 'Valider, mois suivant'}</button></div></>
}

function BoursesFinales({ c, depuis }: { c: Conseil; depuis: Conseil }) {
  const { reponse, lancer } = useAction()
  const bourses = c.comptes.filter((x) => x.type === 'saisi'), livrets = c.comptes.filter((x) => x.type === 'livret')
  const ligne = (x: Conseil['comptes'][number]) => <div className="row" key={x.id}><label htmlFor={`solde${x.id}`}><b>{x.nom}</b><br /><span className="soft">Au {dateFr(depuis.bilan.debut)} : {euros(depuis.comptes.find((y) => y.id === x.id)?.solde ?? 0)}</span></label>
    <Montant id={`solde${x.id}`} valeur={x.saisi ?? (x.type === 'livret' ? c.calcul.attendu[x.id] : null)} placeholder="Solde en €" change={(n) => lancer(() => saisirSolde(x.id, n))} /></div>
  return <>{bourses.length ? <><p>Combien restait-il le <b>{dateFr(c.bilan.fin, true)}</b> au soir ? Un montant approximatif suffit.</p><div className="list">{bourses.map(ligne)}</div>
    <p className="soft">Tout ce qui a été dépensé avec ces bourses comptera dans la dernière période, à partir du {dateFr(plusJours(c.bilan.debut, 1))}.</p></> : <p>Aucune bourse à compter.</p>}
    {livrets.length > 0 && <details open={livrets.some((x) => x.saisi !== null) || undefined}><summary>Corriger un livret, par exemple pour les intérêts</summary><div className="list">{livrets.map(ligne)}</div></details>}
    <p className="soft">Les livrets avancent seuls grâce aux virements lus dans les relevés.</p><Message r={reponse} /></>
}
