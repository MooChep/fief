'use client'

import { useState } from 'react'
import { archiverCategorie, deconnecter, reglerAdaptation, supprimerCoffre, supprimerCompte, enregistrerCategorie, enregistrerCoffre, enregistrerCompte, enregistrerPreteur, reglerPret, retirerPreteur } from '@/lib/actions'
import type { Categorie, Coffre, Compte, Mouvement, Serments } from '@/lib/etat'
import { euros } from '@/lib/outils'
import { Titre } from './dessins'
import { Message, Montant, Texte, useAction } from './base'
import { EffacerImports } from './conseil'
import { DemanderNom } from './nom'
import { VirementCoffres } from './virement'

export function Forge(p: { coffres: Coffre[]; pret: Serments; comptes: Compte[]; categories: Categorie[]; mouvements: Mouvement[]; adaptation: boolean; ouvert: boolean; nom: string }) {
  return (
    <div className="wrap">
      <Coffres coffres={p.coffres} mouvements={p.mouvements} ouvert={p.ouvert} /><Pret pret={p.pret} /><Adaptation active={p.adaptation} />
      <Comptes comptes={p.comptes} ouvert={p.ouvert} /><LesCategories categories={p.categories} /><Archives /><Recommencer />
      <form action={deconnecter} style={{ textAlign: 'center' }}><p className="soft">Accès de {p.nom}</p><button>Quitter le Fief</button></form>
    </div>
  )
}

function Coffres({ coffres, mouvements, ouvert }: { coffres: Coffre[]; mouvements: Mouvement[]; ouvert: boolean }) {
  const { occupe, reponse, lancer } = useAction()
  const vide = { nom: '', objectif: 0 }
  const [neuf, setNeuf] = useState<typeof vide | null>(null)
  return (
    <section className={'sheet enlumine' + (occupe ? ' occupe' : '')}><Titre titre="La Forge" sous="Les réglages" sujet="forge" /><h2>Les Coffres</h2>
      <div className="list">{coffres.map((c) => <div className="ligne" key={c.id}>
        <label className="large">Nom<Texte valeur={c.nom} change={(n) => lancer(() => enregistrerCoffre(c.id, n, c.objectif))} /></label>
        <label>Objectif en €<Montant valeur={c.objectif} change={(n) => lancer(() => enregistrerCoffre(c.id, c.nom, Math.max(0, n)))} /></label>
        <button disabled={ouvert || c.solde !== 0 || coffres.length < 2} aria-label={`Supprimer ${c.nom}`} onClick={() => { if (confirm(`Supprimer le coffre ${c.nom} ?`)) lancer(() => supprimerCoffre(c.id)) }}>Supprimer</button>
        <span className="soft" style={{ flexBasis: '100%' }}>{c.solde !== 0 ? `Contient ${euros(c.solde)} : videz-le par un virement pour pouvoir le supprimer` : ouvert ? 'Vide : vous pourrez le supprimer après le Conseil en cours' : coffres.length < 2 ? 'Il faut garder au moins un coffre' : 'Vide : vous pouvez le supprimer'}</span></div>)}</div>
      <VirementCoffres coffres={coffres} mouvements={mouvements} />
      {neuf ? <div className="forge"><h3>Un nouveau coffre</h3><div className="ligne">
        <label className="large">Nom<input type="text" maxLength={80} value={neuf.nom} onChange={(e) => setNeuf({ ...neuf, nom: e.target.value })} /></label>
        <label>Objectif en €<Montant valeur={neuf.objectif} change={(n) => setNeuf((x) => x && { ...x, objectif: Math.max(0, n) })} /></label></div>
        <DemanderNom />
        <div className="row"><button onClick={() => setNeuf(null)}>Annuler</button><button className="go" disabled={occupe || !neuf.nom.trim()} onClick={() => lancer(() => enregistrerCoffre(null, neuf.nom, neuf.objectif), () => setNeuf(null))}>Créer le coffre</button></div></div>
        : <div><button onClick={() => setNeuf(vide)}>Forger un nouveau coffre</button></div>}
      <Message r={reponse} /></section>
  )
}

function Pret({ pret }: { pret: Serments }) {
  const { occupe, reponse, lancer } = useAction()
  const [neuf, setNeuf] = useState<{ nom: string; montant: number } | null>(null)
  const dernier = Math.max(0, ...pret.preteurs.map((p) => p.rang))
  return (
    <section id="serments" className={'sheet' + (occupe ? ' occupe' : '')}><div><h2>Les Serments</h2><p className="soft">Le prêt de la maison</p></div>
      <div className="row"><label htmlFor="mens"><b>Montant versé chaque mois</b></label><Montant id="mens" valeur={pret.mensualite} change={(n) => lancer(() => reglerPret(Math.max(0, n)))} /></div>
      <p>Le tour 1 est payé en premier, puis le tour 2. Les personnes qui ont le même tour sont payées en même temps, à parts égales.</p>
      <div className="list">{pret.preteurs.map((p) => <div className="ligne" key={p.id}>
        <label className="large">Nom<Texte valeur={p.nom} change={(n) => lancer(() => enregistrerPreteur(p.id, n, p.montant, p.rang))} /></label>
        <label>Prêté en €<Montant valeur={p.montant} change={(n) => lancer(() => enregistrerPreteur(p.id, p.nom, n, p.rang))} /></label>
        <label>Tour<select value={p.rang} onChange={(e) => { const r = Number(e.target.value); lancer(() => enregistrerPreteur(p.id, p.nom, p.montant, r)) }}>{Array.from({ length: Math.max(pret.preteurs.length, dernier) }, (_, i) => <option key={i}>{i + 1}</option>)}</select></label>
        {p.du === p.montant && <button className="croix" aria-label={`Retirer ${p.nom}`} onClick={() => { if (confirm(`Retirer ${p.nom} du prêt ?`)) lancer(() => retirerPreteur(p.id)) }}>×</button>}
        <span className="soft" style={{ flexBasis: '100%' }}>{p.du <= 0 ? 'Entièrement remboursé' : p.actuel ? <span className="warn">C’est son tour</span> : 'Attend son tour'}</span></div>)}</div>
      {neuf ? <div className="forge"><div className="ligne"><label className="large">Nom<input type="text" maxLength={80} value={neuf.nom} onChange={(e) => setNeuf({ ...neuf, nom: e.target.value })} /></label>
        <label>Prêté en €<Montant valeur={neuf.montant} change={(n) => setNeuf((x) => x && { ...x, montant: n })} /></label></div>
        <div className="row"><button onClick={() => setNeuf(null)}>Annuler</button><button className="go" disabled={occupe} onClick={() => lancer(() => enregistrerPreteur(null, neuf.nom, neuf.montant, dernier + 1), () => setNeuf(null))}>Ajouter</button></div></div>
        : <div className="row"><button onClick={() => setNeuf({ nom: '', montant: 0 })}>Ajouter une personne</button><b>Total : {euros(pret.total)}</b></div>}
      <Message r={reponse} /></section>
  )
}

function Adaptation({ active }: { active: boolean }) {
  const { occupe, reponse, lancer } = useAction()
  return (
    <section className={'sheet' + (occupe ? ' occupe' : '')}><div><h2>Le mode d’adaptation</h2><p className="soft">Pour se faire aux nouveaux noms</p></div>
      <label className="chk"><input type="checkbox" checked={active} disabled={occupe} onChange={(e) => { const oui = e.target.checked; lancer(() => reglerAdaptation(oui)) }} /><span>Afficher la traduction du XXIe siècle pendant l’import<br /><span className="soft">Par exemple : Victuailles{active ? ' (courses)' : ''}</span></span></label>
      <Message r={reponse} /></section>
  )
}

const GENRES = {
  saisi: ['Solde noté à la main', 'Son solde sera demandé à chaque Conseil.'],
  livret: ['Livret sans relevé', 'Son solde suit les virements et reste corrigeable.'],
} as const
const COURTS = { courant: 'Compte courant', livret: 'Livret', saisi: 'Bourse, solde noté à la main' }

function Comptes({ comptes, ouvert }: { comptes: Compte[]; ouvert: boolean }) {
  const { occupe, reponse, lancer } = useAction()
  const [neuf, setNeuf] = useState<{ nom: string; type: keyof typeof GENRES } | null>(null)
  return (
    <section className={'sheet' + (occupe ? ' occupe' : '')}><div><h2>Les comptes</h2><p className="soft">Ceux de vos relevés s’ajoutent tout seuls</p></div>
      <div className="list">{comptes.map((c) => <div className="ligne centre" key={c.id}><Texte className="large" aria-label={`Nom du compte ${c.nom}`} valeur={c.nom} change={(n) => lancer(() => enregistrerCompte(c.id, n, c.type))} />
        <span className={'tag' + (c.numero ? ' oui' : '')}>{c.numero ? 'Relevé PDF' : 'Sans relevé'}</span>
        <button disabled={ouvert || c.solde !== 0 || comptes.length < 2} aria-label={`Supprimer ${c.nom}`} onClick={() => { if (confirm(`Supprimer le compte ${c.nom} ? Les anciens bilans ne changent pas.`)) lancer(() => supprimerCompte(c.id)) }}>Supprimer</button>
        <span className="soft" style={{ flexBasis: '100%' }}>{COURTS[c.type]}{c.numero && !c.detaille ? ', solde seul dans le relevé' : ''}. {c.solde !== 0 ? `Contient ${euros(c.solde)} : le solde doit être à zéro pour le supprimer.` : ouvert ? 'Suppression possible après le Conseil en cours.' : ''}</span></div>)}</div>
      {neuf ? <div className="forge"><h3>Un nouveau compte</h3><label className="champ">Nom<input type="text" maxLength={80} placeholder="Par exemple : Espèces" value={neuf.nom} onChange={(e) => setNeuf({ ...neuf, nom: e.target.value })} /></label>
        <label className="champ">Comment le suivre ?<select value={neuf.type} onChange={(e) => setNeuf({ ...neuf, type: e.target.value as keyof typeof GENRES })}>{Object.entries(GENRES).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
        <p className="soft">{GENRES[neuf.type][1]} Il commence à 0 €, son argent sera compté au prochain Conseil.</p>
        <div className="row"><button onClick={() => setNeuf(null)}>Annuler</button><button className="go" disabled={occupe || !neuf.nom.trim()} onClick={() => lancer(() => enregistrerCompte(null, neuf.nom, neuf.type), () => setNeuf(null))}>Ajouter</button></div></div>
        : <div><button onClick={() => setNeuf({ nom: '', type: 'saisi' })}>Ajouter un compte sans relevé</button></div>}
      <Message r={reponse} /></section>
  )
}

function LesCategories({ categories }: { categories: Categorie[] }) {
  const { occupe, reponse, lancer } = useAction()
  const [neuve, setNeuve] = useState<{ nom: string; clair: string; sens: 'depense' | 'revenu' } | null>(null)
  return (
    <section className={'sheet' + (occupe ? ' occupe' : '')}><div><h2>Les catégories</h2><p className="soft">Le nom du Fief et sa traduction</p></div>
      {(['depense', 'revenu'] as const).map((sens) => <div className="list" key={sens}><h3>{sens === 'depense' ? 'Tributs (dépenses)' : 'Récoltes (revenus)'}</h3>{categories.filter((c) => c.sens === sens).map((c) => <div className="ligne" key={c.id}>
        <label className="large">Nom médiéval<Texte valeur={c.nom} change={(n) => lancer(() => enregistrerCategorie(c.id, n, c.description))} /></label>
        <label className="large">En clair<Texte valeur={c.description} change={(n) => lancer(() => enregistrerCategorie(c.id, c.nom, n))} /></label>
        {!c.role && <button className="croix" aria-label={`Supprimer ${c.nom}`} onClick={() => { if (confirm(`Supprimer la catégorie ${c.nom} ? Les bilans scellés ne changent pas. Les opérations du Conseil en cours passent dans ${sens === 'depense' ? 'Divers' : 'Récoltes'}.`)) lancer(() => archiverCategorie(c.id)) }}>×</button>}</div>)}</div>)}
      {neuve ? <div className="forge"><h3>Une nouvelle catégorie</h3><label className="champ">Type<select value={neuve.sens} onChange={(e) => setNeuve({ ...neuve, sens: e.target.value as 'depense' | 'revenu' })}><option value="depense">Tribut (dépense)</option><option value="revenu">Récolte (revenu)</option></select></label><label className="champ">Nom médiéval<input type="text" maxLength={80} placeholder="Par exemple : Ménagerie" value={neuve.nom} onChange={(e) => setNeuve({ ...neuve, nom: e.target.value })} /></label>
        <label className="champ">En clair, au XXIe siècle<input type="text" maxLength={80} placeholder="Par exemple : animaux" value={neuve.clair} onChange={(e) => setNeuve({ ...neuve, clair: e.target.value })} /></label>
        <div className="row"><button onClick={() => setNeuve(null)}>Annuler</button><button className="go" disabled={occupe || !neuve.nom.trim()} onClick={() => lancer(() => enregistrerCategorie(null, neuve.nom, neuve.clair, neuve.sens), () => setNeuve(null))}>Ajouter</button></div></div>
        : <div><button onClick={() => setNeuve({ nom: '', clair: '', sens: 'depense' })}>Ajouter une catégorie</button></div>}
      <Message r={reponse} /></section>
  )
}

function Archives() {
  return (
    <section className="sheet"><div><h2>Emporter les archives</h2><p className="soft">Toutes vos données, à tout moment</p></div>
      <p>Un seul fichier .zip contient des tableaux CSV, lisibles dans Excel, et une copie complète pour tout restaurer. Vos mots de passe n’y sont pas.</p>
      <div><a className="btn go" href="/archives" download>Exporter toutes les données</a></div></section>
  )
}

function Recommencer() {
  return (
    <details className="narrow"><summary>Recommencer les imports</summary><div className="forge">
      <p>Efface les comptes, les relevés importés, les bilans et les budgets, puis revient au point de départ. Vos accès, vos coffres, vos catégories, le prêt et la mémoire de vos choix restent.</p><EffacerImports /></div></details>
  )
}
