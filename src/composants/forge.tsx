'use client'

import { useState } from 'react'
import { archiverCategorie, deconnecter, enregistrerCategorie, enregistrerCoffre, enregistrerCompte, enregistrerPreteur, fermerCoffre, reglerPret, retirerPreteur } from '@/lib/actions'
import type { Categorie, Coffre, Compte, Serments } from '@/lib/etat'
import { euros } from '@/lib/outils'
import { Titre } from './dessins'
import { Message, Montant, Texte, useAction } from './base'
import { DemanderNom } from './nom'

export function Forge(p: { coffres: Coffre[]; pret: Serments; comptes: Compte[]; categories: Categorie[]; nom: string }) {
  return (
    <div className="wrap">
      <Coffres coffres={p.coffres} /><Pret pret={p.pret} />
      <div className="two"><Comptes comptes={p.comptes} /><LesCategories categories={p.categories} /></div>
      <form action={deconnecter} style={{ textAlign: 'center' }}><p className="soft">Accès de {p.nom}</p><button>Quitter le Fief</button></form>
    </div>
  )
}

function Coffres({ coffres }: { coffres: Coffre[] }) {
  const { occupe, reponse, lancer } = useAction()
  const vide = { nom: '', objectif: 0 }
  const [neuf, setNeuf] = useState<typeof vide | null>(null), [ferme, setFerme] = useState<Coffre | null>(null)
  return (
    <section className={'sheet enlumine' + (occupe ? ' occupe' : '')}><Titre titre="La Forge" sous="Les réglages" sujet="forge" /><h2>Les Coffres</h2>
      <div className="list">{coffres.map((c) => <div className="ligne" key={c.id}>
        <label className="large">Nom<Texte valeur={c.nom} change={(n) => lancer(() => enregistrerCoffre(c.id, n, c.objectif))} /></label>
        <label>Objectif en €<Montant valeur={c.objectif} change={(n) => lancer(() => enregistrerCoffre(c.id, c.nom, Math.max(0, n)))} /></label>
        {coffres.length > 1 && <button onClick={() => setFerme(c)}>Fermer</button>}</div>)}</div>
      {ferme && <div className="forge"><b>Fermer {ferme.nom}</b><label className="champ" htmlFor="vers">{ferme.solde ? `Ses ${euros(ferme.solde)} et sa part de ${ferme.pourcentage} % vont dans` : `Sa part de ${ferme.pourcentage} % va dans`}</label>
        <div className="ligne"><select id="vers" className="large">{coffres.filter((c) => c.id !== ferme.id).map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}</select>
          <button onClick={() => setFerme(null)}>Annuler</button><button className="go" onClick={() => { const v = Number((document.getElementById('vers') as HTMLSelectElement).value); lancer(() => fermerCoffre(ferme.id, v), () => setFerme(null)) }}>Fermer le coffre</button></div></div>}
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

const GENRES = { courant: 'compte courant', livret: 'livret', saisi: 'bourse' }
function Comptes({ comptes }: { comptes: Compte[] }) {
  const { occupe, reponse, lancer } = useAction()
  const [nom, setNom] = useState(''), [type, setType] = useState('livret')
  return (
    <section className={'sheet' + (occupe ? ' occupe' : '')}><h2>Les comptes</h2>
      <div className="list">{comptes.map((c) => <div className="ligne" key={c.id}><Texte className="large" aria-label={`Nom du compte ${c.nom}`} valeur={c.nom} change={(n) => lancer(() => enregistrerCompte(c.id, n, c.type))} /><span className="soft">{GENRES[c.type]}</span></div>)}</div>
      <details><summary>Ajouter un compte</summary><div className="ligne"><label className="large">Nom<input type="text" maxLength={80} value={nom} onChange={(e) => setNom(e.target.value)} /></label>
        <label>Genre<select value={type} onChange={(e) => setType(e.target.value)}><option value="livret">Livret</option><option value="saisi">Bourse</option></select></label>
        <button disabled={occupe || !nom.trim()} onClick={() => lancer(() => enregistrerCompte(null, nom, type), () => setNom(''))}>Ajouter</button></div></details>
      <Message r={reponse} /></section>
  )
}

function LesCategories({ categories }: { categories: Categorie[] }) {
  const { occupe, reponse, lancer } = useAction()
  const [nom, setNom] = useState('')
  return (
    <section className={'sheet' + (occupe ? ' occupe' : '')}><h2>Les catégories</h2>
      <div className="list">{categories.map((c) => <div className="ligne" key={c.id}>
        <Texte className="large" aria-label={`Nom de la catégorie ${c.nom}`} valeur={c.nom} change={(n) => lancer(() => enregistrerCategorie(c.id, n, c.description))} />
        {!c.role && <button className="croix" aria-label={`Retirer ${c.nom}`} onClick={() => { if (confirm(`Retirer la catégorie ${c.nom} ? Les anciens bilans ne changent pas.`)) lancer(() => archiverCategorie(c.id)) }}>×</button>}
        {c.description && <span className="soft" style={{ flexBasis: '100%' }}>{c.description}</span>}</div>)}</div>
      <div className="ligne"><label className="large">Nouvelle catégorie de dépenses<input type="text" maxLength={80} value={nom} onChange={(e) => setNom(e.target.value)} /></label>
        <button disabled={occupe || !nom.trim()} onClick={() => lancer(() => enregistrerCategorie(null, nom, ''), () => setNom(''))}>Ajouter</button></div>
      <Message r={reponse} /></section>
  )
}
