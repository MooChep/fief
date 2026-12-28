import Link from 'next/link'
import { Barre, Euros } from '@/composants/base'
import { Courbe } from '@/composants/courbe'
import { DessinCoffre, Scene } from '@/composants/dessins'
import { VirementCoffres } from '@/composants/virement'
import { ancienImport, bilansOuverts, coffres, dernierJour, historique, moisEntier, mouvements, serments, sortiesCoffres, entrer } from '@/lib/etat'
import { lireUn, reglage } from '@/lib/bd'
import { aujourdhui, dateFr, euros, moisAttendus, deMois, moisFr, nombre, plusMois, signe } from '@/lib/outils'

export default async function Page() {
  await entrer()
  const lesCoffres = coffres(), fortune = lesCoffres.reduce((s, c) => s + c.solde, 0), passe = historique(), ouverts = bilansOuverts(), ouvert = ouverts[0], pret = serments(), jour = dernierJour()
  const initiale = lireUn<{ m: number }>('SELECT COALESCE(sum(solde_initial), 0) m FROM compte')!.m
  const sorties = sortiesCoffres(), points = [{ date: reglage('depart')!, valeur: initiale }, ...passe.map((b) => ({ date: b.fin, valeur: b.fortune, sorties: sorties.get(b.id) }))].slice(-13)
  const avant = points.at(-2), attendus = moisAttendus(jour, aujourdhui(), moisEntier())
  const [titre, sous, bouton] = ancienImport() ? ['Vos relevés PDF arrivent dans le Fief', 'Il faut repartir du point de départ', 'Voir comment faire']
    : ouverts.length > 1 ? ['Le Grand Rattrapage est ouvert', `${ouverts.length} mois, ${deMois(ouvert.fin)} à ${moisFr(ouverts[ouverts.length - 1].fin)}`, 'Continuer le rattrapage']
    : ouvert ? ['Le Conseil du Trésor est ouvert', `Bilan ${deMois(ouvert.fin)}, étape ${ouvert.etape + 1} sur 6`, 'Reprendre le Conseil']
      : attendus.length > 1 ? [`${attendus.length} mois à rattraper`, `${deMois(attendus[0], true)} à ${moisFr(attendus[attendus.length - 1])}, en une seule fois`, 'Commencer']
        : attendus.length ? ['Le Conseil du Trésor vous attend', `Bilan ${deMois(attendus[0])}`, 'Ouvrir le Conseil']
          : ['Le Fief est à jour', `Prochains relevés : ${moisFr(plusMois(jour, 1))}`, 'Voir le Conseil']
  return <>
    <section className="hero"><Scene /><div className="txt"><h1>Le Trésor</h1><p className="big num">{nombre(fortune)}&nbsp;€</p>
      <p>Au {dateFr(jour, true)}{avant && <><br />{signe(fortune - avant.valeur)} depuis le bilan précédent</>}</p></div><div className="frise" /></section>
    <div className="wrap">
      <section className="sheet"><div className="row"><div><h2>{titre}</h2><p className="soft">{sous}</p></div>
        <Link className="btn go" href="/conseil">{bouton}</Link></div></section>
      <section className="sheet"><div><h2>Les Coffres</h2><p className="soft">Vos projets d’épargne</p></div>
        <div className="coffres">{lesCoffres.map((c) => { const r = c.objectif ? c.solde / c.objectif : 0; return (
          <div className="coffre" key={c.id}><DessinCoffre plein={c.objectif ? r : c.solde > 0 ? 0.5 : 0} /><div><div className="row"><b>{c.nom}</b><Euros n={c.solde} /></div>
            {c.objectif > 0 && <Barre part={r} />}<p className="soft">{c.objectif ? `${Math.floor(r * 100)} % de ${euros(c.objectif)}` : 'Sans objectif'}</p></div></div>) })}</div><VirementCoffres coffres={lesCoffres} mouvements={mouvements()} /></section>
      {points.length > 1 && <section className="sheet"><div><h2>L’histoire du Trésor</h2><p className="soft">Fortune globale à chaque Conseil. Une baisse payée par un coffre porte son nom.</p></div><Courbe points={points} /></section>}
      {pret.preteurs.length > 0 && <section className="sheet"><div className="row"><div><h2>Les Serments</h2><p className="soft">Reste à rembourser sur le prêt de la maison</p></div>
        <div className="row"><span className="tot"><Euros n={pret.du} /></span><Link className="btn" href="/serments">Voir le suivi</Link></div></div></section>}
    </div>
  </>
}
