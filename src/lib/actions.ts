'use server'

import { randomUUID, timingSafeEqual } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { bloque, chiffrer, codeInvitation, exiger, fermerSession, MAX_COMPTES, nombreComptes, ouvrirSession, rater, reussir, verifier } from './auth'
import { bd, ecrire, lire, lireUn, reglage, regler, sauvegarder } from './bd'
import { partager, verser } from './calcul'
import { categorieProbable, compteVise, motif, paires } from './classement'
import { bilanOuvert, bilansOuverts, categories, coffres, comptes, conseil, conseils, dernierJour, dernierScelle, installe, serments, type Conseil } from './etat'
import { decoder, lireOfx, type ReleveOfx } from './ofx'
import { aujourdhui, dateFr, estDate, euros, finsPassees } from './outils'

export type Reponse = { erreur?: string; info?: string; choix?: { cle: string; nom: string }[] }

class Refus extends Error {}
const refuser = (message: string): never => { throw new Refus(message) }

/** Vérifie la session, exécute dans une seule transaction, puis rafraîchit les écrans. */
async function agir(f: () => Reponse | void): Promise<Reponse> {
  await exiger()
  try {
    const r = bd().transaction(f)() ?? {}
    revalidatePath('/', 'layout')
    return r
  } catch (e) {
    if (e instanceof Refus) return { erreur: e.message }
    console.error(e)
    return { erreur: 'Une erreur est survenue. Rien n’a été modifié.' }
  }
}

const net = (s: unknown, max = 80) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const nomme = (s: unknown) => net(s) || refuser('Donnez un nom.')
const argent = (n: unknown, min = 0): number => (Number.isSafeInteger(n) && (n as number) >= min && Math.abs(n as number) < 1e12 ? (n as number) : refuser('Ce montant n’est pas valable.'))
const pourcent = (n: unknown): number => (Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 100 ? (n as number) : refuser('Un pourcentage va de 0 à 100.'))
const enCours = () => bilanOuvert() ?? refuser('Aucun Conseil n’est ouvert.')

// ── Accès ──────────────────────────────────────────────────────────────────

export async function connecter(_: Reponse, f: FormData): Promise<Reponse> {
  const email = net(f.get('email'), 200).toLowerCase()
  if (bloque(email)) return { erreur: 'Trop d’essais. Réessayez dans 15 minutes.' }
  const id = verifier(email, String(f.get('motDePasse') ?? '').slice(0, 200))
  if (id === null) {
    rater(email)
    return { erreur: 'E-mail ou mot de passe incorrect.' }
  }
  reussir(email)
  await ouvrirSession(id)
  redirect('/')
}

export async function inscrire(_: Reponse, f: FormData): Promise<Reponse> {
  const nom = net(f.get('nom')), email = net(f.get('email'), 200).toLowerCase(), mdp = String(f.get('motDePasse') ?? '')
  if (nombreComptes() >= MAX_COMPTES) return { erreur: 'Les deux accès du Fief existent déjà.' }
  if (bloque('invitation')) return { erreur: 'Trop d’essais. Réessayez dans 15 minutes.' }
  const recu = Buffer.from(net(f.get('code'))), attendu = Buffer.from(codeInvitation())
  if (recu.length !== attendu.length || !timingSafeEqual(recu, attendu)) {
    rater('invitation')
    return { erreur: 'Ce code d’invitation n’est pas le bon.' }
  }
  if (!nom || !/^\S+@\S+\.\S+$/.test(email)) return { erreur: 'Indiquez un nom et un e-mail valable.' }
  if (mdp.length < 10 || mdp.length > 200) return { erreur: 'Choisissez un mot de passe d’au moins 10 caractères.' }
  if (lireUn('SELECT 1 FROM utilisateur WHERE email = ?', email)) return { erreur: 'Cet e-mail a déjà un accès.' }
  const { lastInsertRowid } = ecrire('INSERT INTO utilisateur (nom, email, mot_de_passe) VALUES (?, ?, ?)', nom, email, chiffrer(mdp))
  await ouvrirSession(Number(lastInsertRowid))
  redirect('/')
}

export async function deconnecter() {
  await fermerSession()
  redirect('/connexion')
}

// ── Point de départ ────────────────────────────────────────────────────────

export type Depart = {
  date: string
  comptes: { nom: string; type: string; solde: number }[]
  coffres: { nom: string; objectif: number; pourcentage: number }[]
  preteurs: { nom: string; montant: number; rang: number }[]
  mensualite: number; pretDebut: string
}

const CATEGORIES: [string, string, string, string | null][] = [
  ['Logis', 'logement et factures', 'depense', null],
  ['Victuailles', 'courses', 'depense', null],
  ['Montures et routes', 'transports', 'depense', null],
  ['Taverne et loisirs', 'sorties', 'depense', null],
  ['Apothicaire', 'santé', 'depense', null],
  ['Divers', 'le reste', 'depense', 'divers'],
  ['Serments', 'prêt de la maison', 'depense', 'serments'],
  ['Bourses', 'Revolut et espèces', 'depense', 'bourses'],
  ['Récoltes', 'salaires et autres revenus', 'revenu', 'recolte'],
]

const rangValable = (r: unknown): number => (Number.isInteger(r) && (r as number) >= 1 && (r as number) <= 99 ? (r as number) : refuser('Le numéro de tour va de 1 à 99.'))

export async function fonder(d: Depart): Promise<Reponse> {
  const r = await agir(() => {
    if (installe()) refuser('Le Fief est déjà fondé.')
    if (!estDate(d.date) || d.date > aujourdhui()) refuser('La date de départ doit être passée ou celle d’aujourd’hui.')
    if (!d.comptes.some((c) => c.type === 'courant')) refuser('Ajoutez au moins un compte courant.')
    if (!d.coffres.length) refuser('Ajoutez au moins un coffre.')
    if (d.coffres.reduce((s, c) => s + pourcent(c.pourcentage), 0) !== 100) refuser('Les pourcentages des coffres doivent faire 100 %.')
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.pretDebut)) refuser('Le mois du premier versement n’est pas valable.')
    for (const c of d.comptes) {
      if (!['courant', 'livret', 'saisi'].includes(c.type)) refuser('Type de compte inconnu.')
      ecrire('INSERT INTO compte (nom, type, solde_initial) VALUES (?, ?, ?)', nomme(c.nom), c.type, argent(c.solde, c.type === 'courant' ? -1e12 : 0))
    }
    const fortune = d.comptes.reduce((s, c) => s + c.solde, 0)
    if (fortune < 0) refuser('Le total des comptes est négatif : il n’y a rien à répartir.')
    const parts = partager(fortune, d.coffres.map((c, id) => ({ id, pourcentage: c.pourcentage })))
    d.coffres.forEach((c, i) => ecrire('INSERT INTO coffre (nom, objectif, solde_initial, pourcentage, cree_le) VALUES (?, ?, ?, ?, ?)', nomme(c.nom), argent(c.objectif), parts[i], c.pourcentage, d.date))
    for (const p of d.preteurs) ecrire('INSERT INTO preteur (nom, montant, rang) VALUES (?, ?, ?)', nomme(p.nom), argent(p.montant, 1), rangValable(p.rang))
    for (const c of CATEGORIES) ecrire('INSERT INTO categorie (nom, description, sens, role) VALUES (?, ?, ?, ?)', ...c)
    regler('mensualite', argent(d.mensualite))
    regler('pret_debut', d.pretDebut)
    regler('depart', d.date)
  })
  if (!r.erreur) redirect('/')
  return r
}

// ── Conseil du Trésor ──────────────────────────────────────────────────────

function ouvrirBilan(debut: string, fin: string) {
  const { lastInsertRowid: id } = ecrire('INSERT INTO bilan (debut, fin) VALUES (?, ?)', debut, fin)
  for (const c of coffres()) ecrire('INSERT INTO part (bilan_id, coffre_id, pourcentage) VALUES (?, ?, ?)', id, c.id, c.pourcentage)
}

export async function ouvrirConseil(fin: string): Promise<Reponse> {
  return agir(() => {
    if (bilanOuvert()) return
    const debut = dernierJour()
    if (!estDate(fin) || fin > aujourdhui()) refuser('La date du bilan doit être passée ou celle d’aujourd’hui.')
    if (fin <= debut) refuser(`Le bilan doit se terminer après le ${dateFr(debut, true)}.`)
    ouvrirBilan(debut, fin)
  })
}

/** Ouvre d'un coup toutes les périodes déjà terminées. */
export const ouvrirRattrapage = async () => agir(() => {
  if (bilanOuvert()) return
  let debut = dernierJour()
  const fins = finsPassees(reglage('depart')!, debut, aujourdhui())
  if (fins.length < 2) refuser('Il n’y a pas plusieurs périodes à rattraper.')
  for (const fin of fins) { ouvrirBilan(debut, fin); debut = fin }
  regler('etape_rattrapage', 0)
})

export const abandonnerConseil = async () => agir(() => {
  enCours()
  ecrire('DELETE FROM bilan WHERE scelle_le IS NULL')
})

/** Ce qui empêche de quitter une étape vers la suivante, ou null si tout est en ordre. */
function manque(c: Conseil, etape: number): string | null {
  const k = c.calcul
  if (etape === 0 && c.comptes.some((x) => x.type === 'courant' && !c.releves.some((y) => y.compteId === x.id))) return 'Il manque un relevé.'
  if (etape === 1 && c.dernier && c.comptes.some((x) => x.type === 'saisi' && x.saisi === null)) return 'Indiquez combien il reste dans chaque bourse.'
  if (etape === 2 && c.operations.some((o) => !o.verifiee)) return 'Il reste des opérations à vérifier.'
  if (etape === 4 && k.pourcentages !== 100) return 'Le partage doit faire 100 %.'
  if (etape === 4 && Object.values(k.coffres).some((v) => v < 0)) return 'Un coffre passerait sous zéro. Revoyez le partage.'
  return null
}

function avancer(etape: number) {
  if (bilansOuverts().length > 1) refuser('Un rattrapage est en cours.')
  const c = conseil() ?? refuser('Aucun Conseil n’est ouvert.')
  if (!Number.isInteger(etape) || etape < 0 || etape > 5) refuser('Étape inconnue.')
  for (let i = 0; i < etape; i++) {
    const m = manque(c, i)
    if (m) refuser(m)
  }
  ecrire('UPDATE bilan SET etape = ? WHERE id = ?', etape, c.bilan.id)
}
export const allerEtape = async (etape: number) => agir(() => avancer(etape))

const ETAPES_RATTRAPAGE = [0, 2, 1, 4]

/** Étapes du rattrapage : relevés, catégories, bourses, partage de chaque période, sceaux. */
export const allerEtapeRattrapage = async (etape: number) => agir(() => {
  const tous = conseils()
  if (tous.length < 2) refuser('Aucun rattrapage n’est en cours.')
  if (!Number.isInteger(etape) || etape < 0 || etape > 4) refuser('Étape inconnue.')
  for (const e of ETAPES_RATTRAPAGE.slice(0, etape)) for (const c of tous) {
    const m = manque(c, e) ?? (e === 4 && !c.bilan.etape ? 'Validez le partage de cette période.' : null)
    if (m) refuser(e === 1 || e === 2 ? m : `Période du ${dateFr(c.bilan.fin)} : ${m}`)
  }
  regler('etape_rattrapage', etape)
})

/** Valide le partage d'une période du rattrapage, et le recopie sur les suivantes si demandé. */
export const repartirPeriode = async (bilanId: number, parts: Record<number, number>, recopier: boolean) => agir(() => {
  const ouverts = bilansOuverts(), i = ouverts.findIndex((b) => b.id === bilanId)
  if (i < 0) refuser('Cette période n’est pas ouverte.')
  for (const b of recopier ? ouverts.slice(i) : [ouverts[i]]) enregistrerParts(b.id, parts)
  const m = manque(conseils()[i], 4)
  if (m) refuser(m)
  ecrire('UPDATE bilan SET etape = 4 WHERE id = ?', bilanId)
})

export async function importerReleve(f: FormData): Promise<Reponse> {
  const fichier = f.get('fichier'), compteId = Number(f.get('compte')), choisi = f.get('releve')
  await exiger()
  if (!(fichier instanceof File) || !fichier.size) return { erreur: 'Choisissez un fichier.' }
  if (fichier.size > 5e6) return { erreur: 'Ce fichier est trop gros pour un relevé.' }
  let releves: ReleveOfx[]
  try {
    releves = lireOfx(decoder(new Uint8Array(await fichier.arrayBuffer())))
  } catch (e) {
    return { erreur: e instanceof Error ? e.message : 'Fichier illisible.' }
  }
  return agir(() => {
    const ouverts = bilansOuverts(), premier = enCours(), bilan = ouverts[ouverts.length - 1]
    const compte = lireUn<{ id: number; nom: string; ofx_id: string | null }>("SELECT id, nom, ofx_id FROM compte WHERE id = ? AND type = 'courant'", compteId) ?? refuser('Compte inconnu.')
    let releve = typeof choisi === 'string' && choisi ? releves[Number(choisi)] : releves.find((r) => compte.ofx_id && r.compte === compte.ofx_id)
    if (!releve && releves.length === 1) releve = releves[0]
    if (!releve) return { choix: releves.map((r, i) => ({ cle: String(i), nom: `Compte finissant par ${r.compte.slice(-4) || '?'}, ${r.operations.length} opérations` })) }
    if (compte.ofx_id && releve.compte !== compte.ofx_id) refuser(`Ce relevé ne vient pas du compte ${compte.nom}.`)
    const autre = releve.compte && lireUn<{ nom: string }>('SELECT nom FROM compte WHERE ofx_id = ? AND id <> ?', releve.compte, compte.id)
    if (autre) refuser(`Ce relevé est celui du compte ${autre.nom}.`)
    if (releve.compte) ecrire('UPDATE compte SET ofx_id = ? WHERE id = ?', releve.compte, compte.id)

    const depart = lireUn<{ valeur: string }>("SELECT valeur FROM reglage WHERE cle = 'depart'")!.valeur
    const cats = new Map(categories().map((c) => [c.nom, c.id])), recolte = categories().find((c) => c.role === 'recolte')!.id
    const { mensualite, du } = serments(), sermentsId = categories().find((c) => c.role === 'serments')!.id
    const lesComptes = comptes()
    const divers = categories().find((c) => c.role === 'divers')!.id
    const lues = new Map<number, number>()
    let connues = 0, reportees = 0, apres = 0
    const vues = new Map<string, number>()
    for (const o of releve.operations) {
      const base = `${o.date}|${o.montant}|${o.libelle}`, n = vues.get(base) ?? 0
      vues.set(base, n + 1)
      if (o.date <= depart) continue
      if (o.date > bilan.fin) { reportees++; apres += o.montant; continue }
      const cle = `${base}|${n}`
      const connue = lireUn<{ bilan_id: number }>('SELECT bilan_id FROM operation WHERE compte_id = ? AND (cle = ? OR (fitid = ? AND date = ? AND montant = ?))', compte.id, cle, o.fitid, o.date, o.montant)
      if (connue) { if (!ouverts.some((b) => b.id === connue.bilan_id)) connues++; continue }
      // Une opération déjà recopiée à la main est reconnue, pas ajoutée une seconde fois.
      const recopiee = lireUn<{ id: number }>("SELECT id FROM operation WHERE compte_id = ? AND date = ? AND montant = ? AND cle LIKE 'main|%' ORDER BY id", compte.id, o.date, o.montant)
      const cible = ouverts.find((b) => o.date <= b.fin) ?? premier
      lues.set(cible.id, (lues.get(cible.id) ?? 0) + 1)
      if (recopiee) { ecrire('UPDATE operation SET cle = ?, fitid = ?, libelle = ? WHERE id = ?', cle, o.fitid, o.libelle, recopiee.id); continue }

      let categorie: number | null = null, coffre: number | null = null, vers: number | null = null, verifiee = 0, retenue = 0
      const regle = lireUn<{ categorie_id: number | null; coffre_id: number | null; vers_compte_id: number | null }>(`
        SELECT r.* FROM regle r LEFT JOIN categorie c ON c.id = r.categorie_id LEFT JOIN coffre k ON k.id = r.coffre_id LEFT JOIN compte v ON v.id = r.vers_compte_id
        WHERE r.motif = ? AND COALESCE(c.archive, k.archive, v.archive, 0) = 0 AND COALESCE(r.categorie_id, r.coffre_id, r.vers_compte_id) IS NOT NULL`, cleRegle(o.libelle, o.montant))
      const vise = compteVise(o.libelle, lesComptes, compte.id), probable = cats.get(categorieProbable(o.libelle, o.montant) ?? '')
      if (regle && regle.vers_compte_id !== compte.id) { categorie = regle.categorie_id; coffre = regle.coffre_id; vers = regle.vers_compte_id; verifiee = 1; retenue = 1 }
      else if (vise) { vers = vise; verifiee = 1 }
      else if (probable) { categorie = probable; verifiee = 1 }
      else if (du > 0 && mensualite > 0 && o.montant === -mensualite && /VIR/i.test(o.libelle)) categorie = sermentsId
      else categorie = o.montant > 0 ? recolte : divers
      ecrire('INSERT INTO operation (bilan_id, compte_id, date, montant, libelle, fitid, cle, categorie_id, coffre_id, vers_compte_id, verifiee, retenue) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', cible.id, compte.id, o.date, o.montant, o.libelle, o.fitid, cle, categorie, coffre, vers, verifiee, retenue)
    }

    // Virements entre les deux comptes courants, y compris si l'autre relevé vient d'arriver.
    const seules = lire<{ id: number; compteId: number; date: string; montant: number; libelle: string }>('SELECT id, compte_id compteId, date, montant, libelle FROM operation WHERE bilan_id IN (SELECT id FROM bilan WHERE scelle_le IS NULL) AND vers_compte_id IS NULL AND coffre_id IS NULL')
    for (const [a, b] of paires(seules))
      for (const [o, v] of [[a, b], [b, a]]) ecrire('UPDATE operation SET categorie_id = NULL, vers_compte_id = ?, verifiee = 1 WHERE id = ?', v.compteId, o.id)

    // Le relevé compte pour chaque période qu'il touche. Avec un seul bilan ouvert, il compte toujours.
    const touches = ouverts.filter((b) => ouverts.length === 1 || lues.has(b.id) || (releve.du !== null && releve.au !== null && releve.du <= b.fin && releve.au > b.debut))
    if (!touches.length) refuser(`Ce relevé ne contient rien entre le ${dateFr(premier.debut, true)} et le ${dateFr(bilan.fin, true)}.`)
    for (const b of touches) {
      const dernier = b.id === bilan.id
      ecrire(`INSERT INTO releve (bilan_id, compte_id, lues, connues, reportees, solde_banque, du, au) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT DO UPDATE SET lues = lues + excluded.lues, connues = excluded.connues, reportees = excluded.reportees, solde_banque = COALESCE(excluded.solde_banque, solde_banque),
          du = min(COALESCE(du, excluded.du), COALESCE(excluded.du, du)), au = max(COALESCE(au, excluded.au), COALESCE(excluded.au, au))`,
        b.id, compte.id, lues.get(b.id) ?? 0, dernier ? connues : 0, dernier ? reportees : 0, dernier && releve.solde !== null ? releve.solde - apres : null, releve.du, releve.au)
    }
  })
}

/** Un même marchand peut débiter et rembourser : la règle dépend aussi du sens. */
const cleRegle = (libelle: string, montant: number) => `${montant > 0 ? '+' : '-'} ${motif(libelle)}`

export const passerReleve = async (compteId: number) => agir(() => {
  if (!lireUn("SELECT 1 FROM compte WHERE id = ? AND type = 'courant'", compteId)) refuser('Compte inconnu.')
  enCours()
  for (const b of bilansOuverts()) ecrire('INSERT INTO releve (bilan_id, compte_id, lues, connues, reportees) VALUES (?, ?, 0, 0, 0) ON CONFLICT DO NOTHING', b.id, compteId)
})

export type Saisie = { compteId: number; date: string; libelle: string; montant: number; choix: string }

/** Saisie à la main d'une opération. Choix : « cat:3 », « cof:2 », « vers:4 » ou « de:4 » pour un virement. Le montant est toujours positif. */
export const ajouterOperation = async (s: Saisie) => agir(() => {
  if (!lireUn("SELECT 1 FROM compte WHERE id = ? AND type = 'courant' AND archive = 0", s.compteId)) refuser('Compte inconnu.')
  const premier = enCours(), ouverts = bilansOuverts(), fin = ouverts[ouverts.length - 1].fin
  if (!estDate(s.date) || s.date <= premier.debut || s.date > fin) refuser(`La date doit être après le ${dateFr(premier.debut, true)}, et au plus tard le ${dateFr(fin, true)}.`)
  const bilan = ouverts.find((b) => s.date <= b.fin)!, montant = argent(s.montant, 1), [genre, n] = s.choix.split(':'), cible = Number(n)
  let sens = -1, categorie: number | null = null, coffre: number | null = null, vers: number | null = null
  if (genre === 'cat') {
    const c = categories().find((x) => x.id === cible) ?? refuser('Choisissez une catégorie.')
    categorie = c.id
    if (c.sens === 'revenu') sens = 1
  } else if (genre === 'cof') coffre = (coffres().find((x) => x.id === cible) ?? refuser('Coffre inconnu.')).id
  else if (genre === 'vers' || genre === 'de') {
    vers = (comptes().find((x) => x.id === cible && x.id !== s.compteId) ?? refuser('Compte inconnu.')).id
    if (genre === 'de') sens = 1
  } else refuser('Choisissez une catégorie.')
  const libelle = net(s.libelle) || (vers ? 'Virement' : 'Sans libellé')
  ecrire('INSERT INTO operation (bilan_id, compte_id, date, montant, libelle, cle, categorie_id, coffre_id, vers_compte_id, verifiee) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
    bilan.id, s.compteId, s.date, sens * montant, libelle, `main|${randomUUID()}`, categorie, coffre, vers)
})

export const retirerOperation = async (id: number) => agir(() => {
  if (!ecrire("DELETE FROM operation WHERE id = ? AND bilan_id IN (SELECT id FROM bilan WHERE scelle_le IS NULL) AND (cle LIKE 'main|%' OR cle LIKE 'ecart|%')", id).changes) refuser('Seule une opération saisie à la main peut être retirée.')
})

export const saisirSolde = async (compteId: number, montant: number | null) => agir(() => {
  if (!lireUn("SELECT 1 FROM compte WHERE id = ? AND type <> 'courant'", compteId)) refuser('Compte inconnu.')
  ecrire('INSERT INTO solde (bilan_id, compte_id, saisi) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET saisi = excluded.saisi', (enCours(), bilansOuverts().at(-1)!.id), compteId, montant === null ? null : argent(montant))
})

type Ligne = { id: number; libelle: string; montant: number; compte_id: number; categorie_id: number | null; coffre_id: number | null; vers_compte_id: number | null }
const OUVERTES = 'bilan_id IN (SELECT id FROM bilan WHERE scelle_le IS NULL)'
const retenir = (o: Ligne) => {
  // Un achat payé par un coffre est ponctuel : on ne l'apprend pas.
  if (o.coffre_id === null && motif(o.libelle)) ecrire('INSERT OR REPLACE INTO regle VALUES (?, ?, NULL, ?)', cleRegle(o.libelle, o.montant), o.categorie_id, o.vers_compte_id)
}

/** Choix pour une ou plusieurs lignes : « cat:3 », « cof:2 » ou « cpt:4 ». Le choix est retenu pour les prochains mois. */
export const classer = async (ids: number[], choix: string) => agir(() => {
  const [genre, n] = choix.split(':'), cible = Number(n)
  const table = { cat: 'categorie', cof: 'coffre', cpt: 'compte' }[genre] ?? refuser('Choix inconnu.')
  if (!lireUn(`SELECT 1 FROM ${table} WHERE id = ?`, cible)) refuser('Choix inconnu.')
  const appliquer = (o: Ligne) => {
    const x = { ...o, categorie_id: genre === 'cat' ? cible : null, coffre_id: genre === 'cof' ? cible : null, vers_compte_id: genre === 'cpt' ? cible : null }
    ecrire('UPDATE operation SET categorie_id = ?, coffre_id = ?, vers_compte_id = ?, verifiee = 1, retenue = 0 WHERE id = ?', x.categorie_id, x.coffre_id, x.vers_compte_id, o.id)
    return x
  }
  for (const id of ids) {
    const o = lireUn<Ligne>(`SELECT * FROM operation WHERE id = ? AND ${OUVERTES}`, id) ?? refuser('Opération inconnue.')
    if (genre === 'cpt' && cible === o.compte_id) refuser('Choix inconnu.')
    retenir(appliquer(o))
    // Les autres opérations du même marchand qui attendent encore reçoivent la même réponse.
    if (genre !== 'cof' && motif(o.libelle)) for (const autre of lire<Ligne>(`SELECT * FROM operation WHERE verifiee = 0 AND ${OUVERTES}`))
      if (cleRegle(autre.libelle, autre.montant) === cleRegle(o.libelle, o.montant) && (genre !== 'cpt' || autre.compte_id !== cible)) appliquer(autre)
  }
})

export const toutEstJuste = async () => agir(() => {
  enCours()
  for (const o of lire<Ligne>(`SELECT * FROM operation WHERE verifiee = 0 AND ${OUVERTES}`)) {
    retenir(o)
    ecrire('UPDATE operation SET verifiee = 1 WHERE id = ?', o.id)
  }
})

export const ajusterEcart = async (compteId: number) => agir(() => {
  const c = conseils().at(-1) ?? refuser('Aucun Conseil n’est ouvert.')
  const banque = c.releves.find((r) => r.compteId === compteId)?.soldeBanque
  if (banque === null || banque === undefined) return
  const ecart = banque - c.calcul.attendu[compteId]
  if (!ecart) return
  const categorie = c.categories.find((x) => (ecart > 0 ? x.role === 'recolte' : x.role === 'divers'))!
  ecrire('INSERT INTO operation (bilan_id, compte_id, date, montant, libelle, cle, categorie_id) VALUES (?, ?, ?, ?, ?, ?, ?)', c.bilan.id, compteId, c.bilan.fin, ecart, 'Écart avec la banque', `ecart|${c.bilan.id}|${Date.now()}`, categorie.id)
})

function enregistrerParts(bilanId: number, parts: Record<number, number>) {
  for (const [id, p] of Object.entries(parts)) {
    if (!lireUn('SELECT 1 FROM coffre WHERE id = ?', Number(id))) refuser('Coffre inconnu.')
    ecrire('INSERT INTO part (bilan_id, coffre_id, pourcentage) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET pourcentage = excluded.pourcentage', bilanId, Number(id), pourcent(p))
  }
}

/** Enregistre tout le partage, puis change d'étape. */
export const repartir = async (parts: Record<number, number>, etape: number) => agir(() => {
  enregistrerParts(enCours().id, parts)
  avancer(etape)
})

/** Scelle le plus ancien bilan ouvert. */
function scellerUn() {
  const c = conseil() ?? refuser('Aucun Conseil n’est ouvert.')
  const { calcul: k, bilan } = c
  for (let i = 0; i < 5; i++) {
    const m = manque(c, i)
    if (m) refuser(`Bilan du ${dateFr(bilan.fin)} : ${m}`)
  }
  if (!k.juste) refuser('Les coffres et les comptes ne tombent pas juste.')

  for (const x of c.comptes) ecrire('INSERT INTO solde (bilan_id, compte_id, final) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET final = excluded.final', bilan.id, x.id, k.final[x.id])
  for (const x of c.coffres) {
    ecrire('INSERT INTO part VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET montant = excluded.montant', bilan.id, x.id, x.pourcentage, k.parts[x.id])
    ecrire('UPDATE coffre SET pourcentage = ? WHERE id = ?', x.pourcentage, x.id)
  }
  for (const [id, m] of Object.entries(k.parCategorie)) ecrire('INSERT INTO total_categorie VALUES (?, ?, ?)', bilan.id, Number(id), m)

  const sermentsId = c.categories.find((x) => x.role === 'serments')?.id
  let preteurs = serments().preteurs.map(({ id, du, rang }) => ({ id, du, rang }))
  for (const o of c.operations.filter((x) => x.categorieId === sermentsId && x.montant < 0)) {
    const v = verser(preteurs, -o.montant)
    for (const x of v.versements) ecrire('INSERT INTO versement (bilan_id, preteur_id, date, montant) VALUES (?, ?, ?, ?)', bilan.id, x.id, o.date, x.montant)
    preteurs = v.apres
  }
  ecrire('UPDATE bilan SET scelle_le = ?, recettes = ?, depenses = ?, fortune = ? WHERE id = ?', new Date().toISOString(), k.recettes, k.depenses, k.fortune, bilan.id)
}

/** Scelle le Conseil en cours, ou toutes les périodes d'un rattrapage. */
export async function sceller(): Promise<Reponse> {
  const r = await agir(() => {
    const ouverts = bilansOuverts()
    if (ouverts.length > 1 && ouverts.some((b) => !b.etape)) refuser('Validez d’abord le partage de chaque période.')
    do scellerUn(); while (bilanOuvert())
  })
  if (!r.erreur) try { sauvegarder('-scelle') } catch (e) { console.error('Sauvegarde impossible', e) }
  return r
}

export const rouvrir = async () => agir(() => {
  const b = dernierScelle() ?? refuser('Aucun bilan à rouvrir.')
  if (bilanOuvert()) refuser('Un autre Conseil est déjà ouvert. Abandonnez-le d’abord.')
  ecrire('DELETE FROM versement WHERE bilan_id = ?', b.id)
  ecrire('DELETE FROM total_categorie WHERE bilan_id = ?', b.id)
  ecrire('UPDATE solde SET final = NULL WHERE bilan_id = ?', b.id)
  ecrire('UPDATE part SET montant = NULL WHERE bilan_id = ?', b.id)
  ecrire('UPDATE bilan SET scelle_le = NULL, recettes = NULL, depenses = NULL, fortune = NULL, etape = 4 WHERE id = ?', b.id)
})

// ── Budget ─────────────────────────────────────────────────────────────────

export const budgeter = async (numero: number, montants: Record<number, number>) => agir(() => {
  const n = lireUn<{ n: number }>('SELECT count(*) n FROM bilan WHERE scelle_le IS NOT NULL')!.n
  if (numero !== n + 1 && numero !== n + 2) refuser('Ce budget n’est plus modifiable.')
  for (const [id, m] of Object.entries(montants)) {
    if (!lireUn('SELECT 1 FROM categorie WHERE id = ?', Number(id))) refuser('Catégorie inconnue.')
    ecrire('INSERT INTO budget VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET montant = excluded.montant', numero, Number(id), argent(m))
  }
})

// ── Réglages ───────────────────────────────────────────────────────────────

export const enregistrerCoffre = async (id: number | null, nom: string, objectif: number) => agir(() => {
  if (id !== null) { ecrire('UPDATE coffre SET nom = ?, objectif = ? WHERE id = ?', nomme(nom), argent(objectif), id); return }
  const { lastInsertRowid } = ecrire('INSERT INTO coffre (nom, objectif, cree_le) VALUES (?, ?, ?)', nomme(nom), argent(objectif), aujourdhui())
  for (const b of bilansOuverts()) ecrire('INSERT INTO part (bilan_id, coffre_id, pourcentage) VALUES (?, ?, 0)', b.id, lastInsertRowid)
  return { info: 'Coffre forgé. Donnez-lui sa part au prochain Conseil, ou faites un virement depuis un autre coffre.' }
})

/** Virement entre coffres : l'argent ne bouge pas à la banque, seule la répartition change. */
export const virerCoffre = async (de: number, vers: number, montant: number) => agir(() => {
  const source = coffres().find((x) => x.id === de) ?? refuser('Choisissez le coffre à vider.')
  const cible = coffres().find((x) => x.id === vers) ?? refuser('Choisissez le coffre qui reçoit l’argent.')
  if (de === vers) refuser('Choisissez deux coffres différents.')
  if (argent(montant, 1) > source.solde) refuser(`${source.nom} ne contient que ${euros(source.solde)}.`)
  ecrire('INSERT INTO mouvement (date, de_id, vers_id, montant) VALUES (?, ?, ?, ?)', aujourdhui(), de, vers, montant)
  return { info: `${euros(montant)} transférés vers ${cible.nom}.` }
})

/** Un coffre ne se supprime que vide. Son histoire reste dans les Chroniques. */
export const supprimerCoffre = async (id: number) => agir(() => {
  if (bilanOuvert()) refuser('Terminez d’abord le Conseil en cours.')
  const tous = coffres(), c = tous.find((x) => x.id === id) ?? refuser('Coffre inconnu.'), reste = tous.find((x) => x.id !== id) ?? refuser('Il faut garder au moins un coffre.')
  if (c.solde !== 0) refuser(`${c.nom} contient ${euros(c.solde)}. Videz-le d’abord par un virement.`)
  ecrire('UPDATE coffre SET archive = 1, pourcentage = 0, ferme_le = ? WHERE id = ?', aujourdhui(), id)
  ecrire('UPDATE coffre SET pourcentage = pourcentage + ? WHERE id = ?', c.pourcentage, reste.id)
  return { info: `${c.nom} est supprimé.${c.pourcentage ? ` Sa part de ${c.pourcentage} % passe à ${reste.nom}, vous pourrez la changer au prochain Conseil.` : ''}` }
})

export const enregistrerCompte = async (id: number | null, nom: string, type: string) => agir(() => {
  if (id !== null) { ecrire('UPDATE compte SET nom = ? WHERE id = ?', nomme(nom), id); return }
  if (!['courant', 'livret', 'saisi'].includes(type)) refuser('Type de compte inconnu.')
  ecrire('INSERT INTO compte (nom, type) VALUES (?, ?)', nomme(nom), type)
  return { info: 'Compte ajouté avec un solde de 0 €. Son argent sera compté au prochain Conseil.' }
})

export const supprimerCompte = async (id: number) => agir(() => {
  if (bilanOuvert()) refuser('Terminez d’abord le Conseil en cours.')
  const tous = comptes(), c = tous.find((x) => x.id === id) ?? refuser('Compte inconnu.')
  if (tous.length < 2) refuser('Il faut garder au moins un compte.')
  if (c.solde !== 0) refuser(`${c.nom} contient ${euros(c.solde)}. Son solde doit être à zéro.`)
  ecrire('UPDATE compte SET archive = 1, ofx_id = NULL WHERE id = ?', id)
  return { info: `${c.nom} est supprimé.` }
})

export const enregistrerCategorie = async (id: number | null, nom: string, description: string) => agir(() => {
  if (id !== null) ecrire('UPDATE categorie SET nom = ?, description = ? WHERE id = ?', nomme(nom), net(description), id)
  else ecrire("INSERT INTO categorie (nom, description, sens) VALUES (?, ?, 'depense')", nomme(nom), net(description))
})

/** Les bilans scellés gardent la catégorie. Les opérations du Conseil en cours passent dans Divers, à vérifier. */
export const archiverCategorie = async (id: number) => agir(() => {
  if (!ecrire('UPDATE categorie SET archive = 1 WHERE id = ? AND role IS NULL', id).changes) refuser('Cette catégorie est nécessaire au Fief.')
  ecrire(`UPDATE operation SET categorie_id = (SELECT id FROM categorie WHERE role = 'divers'), verifiee = 0, retenue = 0 WHERE categorie_id = ? AND ${OUVERTES}`, id)
})

export const reglerAdaptation = async (oui: boolean) => agir(() => { regler('adaptation', oui ? 'oui' : 'non') })

/** Efface tout sauf les deux accès, après une copie de sauvegarde. */
export async function recommencer(mot: string): Promise<Reponse> {
  await exiger()
  if (net(mot).toLowerCase() !== 'recommencer') return { erreur: 'Écrivez le mot « recommencer » pour confirmer.' }
  try {
    sauvegarder(`-avant-remise-a-zero-${Date.now()}`)
  } catch (e) {
    console.error(e)
    return { erreur: 'La copie de sauvegarde a échoué. Rien n’a été effacé.' }
  }
  const r = await agir(() => {
    for (const t of ['mouvement', 'versement', 'total_categorie', 'part', 'solde', 'operation', 'releve', 'bilan', 'regle', 'budget', 'preteur', 'categorie', 'coffre', 'compte', 'reglage']) ecrire(`DELETE FROM ${t}`)
  })
  if (!r.erreur) redirect('/depart')
  return r
}

export const reglerPret = async (mensualite: number) => agir(() => { regler('mensualite', argent(mensualite)) })

export const enregistrerPreteur = async (id: number | null, nom: string, montant: number, rang: number) => agir(() => {
  if (id === null) { ecrire('INSERT INTO preteur (nom, montant, rang) VALUES (?, ?, ?)', nomme(nom), argent(montant, 1), rangValable(rang)); return }
  const p = serments().preteurs.find((x) => x.id === id) ?? refuser('Prêteur inconnu.')
  if (montant < p.montant - p.du) refuser(`${p.nom} a déjà reçu plus que ce montant.`)
  ecrire('UPDATE preteur SET nom = ?, montant = ?, rang = ? WHERE id = ?', nomme(nom), argent(montant, 1), rangValable(rang), id)
})

export const retirerPreteur = async (id: number) => agir(() => {
  if (lireUn('SELECT 1 FROM versement WHERE preteur_id = ?', id)) refuser('Cette personne a déjà reçu des versements : elle reste dans l’historique.')
  ecrire('DELETE FROM preteur WHERE id = ?', id)
})
