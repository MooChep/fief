'use server'

import { randomUUID, timingSafeEqual } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { bloque, chiffrer, codeInvitation, exiger, fermerSession, MAX_COMPTES, nombreComptes, ouvrirSession, rater, reussir, verifier } from './auth'
import { bd, ecrire, lire, lireUn, reglage, regler, sauvegarder } from './bd'
import { partager, verser } from './calcul'
import { cleTiers } from './classement'
import { ancienImport, bilanOuvert, bilansOuverts, categories, coffres, comptes, conseil, conseils, dernierJour, dernierScelle, installe, serments, type Conseil } from './etat'
import { creerCompte, importer, lireFichiers, ouvrirBilan, relierOperations, resume, retenir } from './importer'
import { aujourdhui, dateFr, estDate, euros, deMois, moisFr, plusMois } from './outils'
import { Refus, refuser } from './refus'
import { suite, type CompteLu, type Nature } from './releves'

export type Reponse = { erreur?: string; info?: string }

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
  /** Les comptes trouvés dans les relevés, dont seul le nom se change. */
  noms: Record<string, string>
  /** Les comptes sans relevé, comme Revolut ou les espèces. */
  comptes: { nom: string; type: string; solde: number }[]
  coffres: { id?: number; nom: string; objectif: number; pourcentage: number }[]
  preteurs: { id?: number; nom: string; montant: number; rang: number }[]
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
  ['Achat du Manoir', 'achat de la maison, compté à part', 'depense', 'maison'],
  ['Récoltes', 'salaires et autres revenus', 'revenu', 'recolte'],
]

const rangValable = (r: unknown): number => (Number.isInteger(r) && (r as number) >= 1 && (r as number) <= 99 ? (r as number) : refuser('Le numéro de tour va de 1 à 99.'))

export type CompteTrouve = { numero: string; nom: string; detail: boolean; solde: number; date: string }
export type Analyse = { erreurs: string[]; mois: string[]; comptes: CompteTrouve[] }

/** Le premier état connu de chaque compte. Un compte sans détail n'a que le solde de son premier relevé. */
const ouvertures = (releves: { releve: { comptes: CompteLu[] } }[]) => {
  const premiers = new Map<string, CompteLu>()
  for (const { releve } of releves) for (const c of releve.comptes) if (!premiers.has(c.numero)) premiers.set(c.numero, c)
  return [...premiers.values()].sort((a, b) => Number(b.type === 'courant') - Number(a.type === 'courant'))
}

/** Lit les relevés sans rien enregistrer, pour préparer le point de départ. */
export async function analyser(f: FormData): Promise<Analyse> {
  await exiger()
  const { releves, erreurs } = await lireFichiers(f), etats = new Map<string, { au: string; solde: number }>()
  for (const { fichier, releve } of releves) for (const c of releve.comptes) {
    const avant = etats.get(c.numero)
    if (avant?.au === c.au) continue
    const probleme = avant && suite(avant, c)
    if (probleme) erreurs.push(`${fichier} : ${probleme}`)
    etats.set(c.numero, { au: c.au, solde: c.nouveau })
  }
  return {
    erreurs, mois: [...new Set(releves.map((r) => r.releve.edite.slice(0, 7) + '-01'))].sort(),
    comptes: ouvertures(releves).map((c) => ({ numero: c.numero, nom: c.nom, detail: c.detail, solde: c.ancien ?? c.nouveau, date: c.du ?? c.au })),
  }
}

export async function fonder(f: FormData): Promise<Reponse> {
  await exiger()
  let d: Depart
  try { d = JSON.parse(String(f.get('depart'))) } catch { return { erreur: 'Une erreur est survenue. Rien n’a été modifié.' } }
  const lecture = await lireFichiers(f)
  if (lecture.erreurs.length) return { erreur: lecture.erreurs.join('\n') }
  const r = await agir(() => {
    if (installe()) refuser('Le Fief est déjà fondé.')
    if (!d.coffres.length) refuser('Ajoutez au moins un coffre.')
    if (d.coffres.reduce((s, c) => s + pourcent(c.pourcentage), 0) !== 100) refuser('Les pourcentages des coffres doivent faire 100 %.')
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.pretDebut)) refuser('Le mois du premier versement n’est pas valable.')
    const lus = ouvertures(lecture.releves), soldeDepart = (c: CompteLu) => c.ancien ?? c.nouveau
    const depart = lus.filter((c) => c.type === 'courant').map((c) => c.du!).sort()[0]
    for (const c of lus) creerCompte(c, net(d.noms[c.numero]) || c.nom, soldeDepart(c))
    for (const c of d.comptes) {
      if (!['livret', 'saisi'].includes(c.type)) refuser('Type de compte inconnu.')
      ecrire('INSERT INTO compte (nom, type, solde_initial) VALUES (?, ?, ?)', nomme(c.nom), c.type, argent(c.solde))
    }
    const fortune = lus.reduce((s, c) => s + soldeDepart(c), 0) + d.comptes.reduce((s, c) => s + c.solde, 0)
    if (fortune < 0) refuser('Le total des comptes est négatif : il n’y a rien à répartir.')

    // Les coffres et les prêteurs gardés d'un départ précédent conservent leur identité, donc la mémoire des choix.
    const garder = (table: 'coffre' | 'preteur', ids: (number | undefined)[]) => {
      for (const { id } of lire<{ id: number }>(`SELECT id FROM ${table}`)) if (!ids.includes(id)) {
        if (table === 'coffre') ecrire('DELETE FROM souvenir WHERE coffre_id = ?', id)
        ecrire(`DELETE FROM ${table} WHERE id = ?`, id)
      }
    }
    garder('coffre', d.coffres.map((c) => c.id))
    garder('preteur', d.preteurs.map((p) => p.id))
    const parts = partager(fortune, d.coffres.map((c, id) => ({ id, pourcentage: c.pourcentage })))
    d.coffres.forEach((c, i) => ecrire('INSERT INTO coffre (id, nom, objectif, solde_initial, pourcentage, cree_le) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET nom = excluded.nom, objectif = excluded.objectif, solde_initial = excluded.solde_initial, pourcentage = excluded.pourcentage, cree_le = excluded.cree_le',
      c.id ?? null, nomme(c.nom), argent(c.objectif), parts[i], c.pourcentage, depart))
    for (const p of d.preteurs) ecrire('INSERT INTO preteur (id, nom, montant, rang) VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET nom = excluded.nom, montant = excluded.montant, rang = excluded.rang', p.id ?? null, nomme(p.nom), argent(p.montant, 1), rangValable(p.rang))
    if (!lireUn('SELECT 1 FROM categorie')) for (const c of CATEGORIES) ecrire('INSERT INTO categorie (nom, description, sens, role) VALUES (?, ?, ?, ?)', ...c)
    regler('mensualite', argent(d.mensualite))
    regler('pret_debut', d.pretDebut)
    regler('depart', depart)
    const { erreurs } = importer(lecture, (g) => bd().transaction(g)())
    if (erreurs.length) refuser(erreurs.join('\n'))
  })
  if (!r.erreur) redirect('/conseil')
  return r
}

// ── Conseil du Trésor ──────────────────────────────────────────────────────

/** Ajoute les relevés PDF au bilan de leur mois, en ouvrant les bilans qui manquent. */
export async function importerReleves(f: FormData): Promise<Reponse> {
  await exiger()
  if (!installe() || ancienImport()) return { erreur: 'Repartez d’abord du point de départ.' }
  const lecture = await lireFichiers(f)
  return agir(() => {
    const r = importer(lecture, (g) => bd().transaction(g)())
    return { info: resume(r) || undefined, erreur: r.erreurs.join('\n') || undefined }
  })
}

/** Ouvre le bilan du mois suivant sans relevé, pour tout saisir à la main. */
export const ouvrirSansReleve = async () => agir(() => {
  if (ancienImport()) refuser('Repartez d’abord du point de départ.')
  const debut = bilansOuverts().at(-1)?.fin ?? dernierJour(), fin = plusMois(debut, 1)
  if (fin > aujourdhui()) refuser(`Le bilan ${deMois(fin)} s’ouvrira le ${dateFr(fin, true)}.`)
  ouvrirBilan(debut, fin)
})

export const abandonnerConseil = async () => agir(() => {
  enCours()
  ecrire('DELETE FROM bilan WHERE scelle_le IS NULL')
})

/** Ce qui empêche de quitter une étape vers la suivante, ou null si tout est en ordre. */
function manque(c: Conseil, etape: number): string | null {
  const k = c.calcul
  if (etape === 0) for (const x of c.comptes) {
    const r = c.releves.find((y) => y.compteId === x.id), ecart = r?.detail ? k.final[x.id] - k.attendu[x.id] : 0
    if (!r && x.type === 'courant') return `Il manque le relevé de ${x.nom} pour ${moisFr(c.bilan.fin)}.`
    if (ecart) return `${x.nom}, ${moisFr(c.bilan.fin)} : il y a un écart de ${euros(Math.abs(ecart))} avec le relevé.`
  }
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

/** Étapes du rattrapage : relevés, catégories, bourses, partage de chaque mois, sceaux. */
export const allerEtapeRattrapage = async (etape: number) => agir(() => {
  const tous = conseils()
  if (tous.length < 2) refuser('Aucun rattrapage n’est en cours.')
  if (!Number.isInteger(etape) || etape < 0 || etape > 4) refuser('Étape inconnue.')
  for (const e of ETAPES_RATTRAPAGE.slice(0, etape)) for (const c of tous) {
    const m = manque(c, e) ?? (e === 4 && !c.bilan.etape ? 'Validez le partage de ce mois.' : null)
    if (m) refuser(e < 3 ? m : `${moisFr(c.bilan.fin)} : ${m}`)
  }
  regler('etape_rattrapage', etape)
})

/** Valide le partage d'un mois du rattrapage, et le recopie sur les suivants si demandé. */
export const repartirPeriode = async (bilanId: number, parts: Record<number, number>, recopier: boolean) => agir(() => {
  const ouverts = bilansOuverts(), i = ouverts.findIndex((b) => b.id === bilanId)
  if (i < 0) refuser('Ce bilan n’est pas ouvert.')
  for (const b of recopier ? ouverts.slice(i) : [ouverts[i]]) enregistrerParts(b.id, parts)
  const m = manque(conseils()[i], 4)
  if (m) refuser(m)
  ecrire('UPDATE bilan SET etape = 4 WHERE id = ?', bilanId)
})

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

type Ligne = { id: number; date: string; libelle: string; tiers: string; nature: Nature; montant: number; compte_id: number; paire_id: number | null }
const OUVERTES = 'bilan_id IN (SELECT id FROM bilan WHERE scelle_le IS NULL)'

/** Choix pour une ou plusieurs lignes : « cat:3 », « cof:2 » ou « cpt:4 ». Le choix est retenu pour les prochains mois. */
export const classer = async (ids: number[], choix: string) => agir(() => {
  const [genre, n] = choix.split(':'), cible = Number(n)
  const table = { cat: 'categorie', cof: 'coffre', cpt: 'compte' }[genre] ?? refuser('Choix inconnu.')
  if (!lireUn(`SELECT 1 FROM ${table} WHERE id = ?`, cible)) refuser('Choix inconnu.')
  const autres = lire<Ligne>(`SELECT * FROM operation WHERE verifiee = 0 AND ${OUVERTES}`)
  const appliquer = (o: Ligne) => {
    // L'autre moitié d'un ancien virement interne redevient une opération à classer.
    if (o.paire_id !== null) ecrire(`UPDATE operation SET paire_id = NULL, vers_compte_id = NULL, verifiee = 0, categorie_id = (SELECT id FROM categorie WHERE role = CASE WHEN montant > 0 THEN 'recolte' ELSE 'divers' END) WHERE id = ? AND ${OUVERTES}`, o.paire_id)
    ecrire('UPDATE operation SET categorie_id = ?, coffre_id = ?, vers_compte_id = ?, paire_id = NULL, verifiee = 1, retenue = 0 WHERE id = ?', genre === 'cat' ? cible : null, genre === 'cof' ? cible : null, genre === 'cpt' ? cible : null, o.id)
    // Vers un compte détaillé, on cherche l'autre moitié du virement.
    const moitie = genre === 'cpt' && lireUn<{ id: number }>(`SELECT id FROM operation WHERE compte_id = ? AND montant = ? AND paire_id IS NULL AND vers_compte_id IS NULL AND coffre_id IS NULL AND abs(julianday(date) - julianday(?)) <= 10 AND ${OUVERTES} ORDER BY abs(julianday(date) - julianday(?)) LIMIT 1`, cible, -o.montant, o.date, o.date)
    if (moitie) relierOperations(o.id, o.compte_id, moitie.id, cible, true)
    retenir(o.id)
  }
  for (const id of ids) {
    const o = lireUn<Ligne>(`SELECT * FROM operation WHERE id = ? AND ${OUVERTES}`, id) ?? refuser('Opération inconnue.')
    if (genre === 'cpt' && cible === o.compte_id) refuser('Choix inconnu.')
    appliquer(o)
    // Un achat payé par un coffre est ponctuel. Les autres choix valent pour les opérations du même commerçant qui attendent encore.
    const cle = cleTiers(o.tiers, o.nature)
    if (genre !== 'cof' && cle) for (const autre of autres)
      if (!ids.includes(autre.id) && autre.nature === o.nature && Math.sign(autre.montant) === Math.sign(o.montant) && cleTiers(autre.tiers, autre.nature) === cle && (genre !== 'cpt' || autre.compte_id !== cible)) appliquer(autre)
  }
})

export const toutEstJuste = async () => agir(() => {
  enCours()
  for (const { id } of lire<{ id: number }>(`SELECT id FROM operation WHERE verifiee = 0 AND ${OUVERTES}`)) {
    ecrire('UPDATE operation SET verifiee = 1 WHERE id = ?', id)
    retenir(id)
  }
})

/** Quand la saisie à la main ne rejoint pas le solde du relevé, ajoute la différence comme opération. */
export const ajusterEcart = async (bilanId: number, compteId: number) => agir(() => {
  const c = conseils().find((x) => x.bilan.id === bilanId) ?? refuser('Aucun Conseil n’est ouvert.')
  const ecart = c.calcul.final[compteId] - c.calcul.attendu[compteId]
  if (!ecart) return
  const categorie = c.categories.find((x) => (ecart > 0 ? x.role === 'recolte' : x.role === 'divers'))!
  ecrire('INSERT INTO operation (bilan_id, compte_id, date, montant, libelle, cle, categorie_id) VALUES (?, ?, ?, ?, ?, ?, ?)', c.bilan.id, compteId, c.bilan.fin, ecart, 'Écart avec la banque', `ecart|${randomUUID()}`, categorie.id)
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
    if (m) refuser(`Bilan ${deMois(bilan.fin)} : ${m}`)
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
  ecrire('UPDATE bilan SET scelle_le = ?, recettes = ?, depenses = ?, fortune = ?, en_chemin = ? WHERE id = ?', new Date().toISOString(), k.recettes, k.depenses, k.fortune, k.enChemin, bilan.id)
}

/** Scelle le Conseil en cours, ou tous les mois d'un rattrapage. */
export async function sceller(): Promise<Reponse> {
  const r = await agir(() => {
    const ouverts = bilansOuverts()
    if (ouverts.length > 1 && ouverts.some((b) => !b.etape)) refuser('Validez d’abord le partage de chaque mois.')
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
  ecrire('UPDATE bilan SET scelle_le = NULL, recettes = NULL, depenses = NULL, fortune = NULL, en_chemin = NULL, etape = 4 WHERE id = ?', b.id)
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
  if (!['livret', 'saisi'].includes(type)) refuser('Type de compte inconnu.')
  ecrire('INSERT INTO compte (nom, type) VALUES (?, ?)', nomme(nom), type)
  return { info: 'Compte ajouté avec un solde de 0 €. Son argent sera compté au prochain Conseil.' }
})

export const supprimerCompte = async (id: number) => agir(() => {
  if (bilanOuvert()) refuser('Terminez d’abord le Conseil en cours.')
  const tous = comptes(), c = tous.find((x) => x.id === id) ?? refuser('Compte inconnu.')
  if (tous.length < 2) refuser('Il faut garder au moins un compte.')
  if (c.solde !== 0) refuser(`${c.nom} contient ${euros(c.solde)}. Son solde doit être à zéro.`)
  ecrire('UPDATE compte SET archive = 1, numero = NULL WHERE id = ?', id)
  return { info: `${c.nom} est supprimé.` }
})

export const enregistrerCategorie = async (id: number | null, nom: string, description: string, sens: 'depense' | 'revenu' = 'depense') => agir(() => {
  if (id !== null) ecrire('UPDATE categorie SET nom = ?, description = ? WHERE id = ?', nomme(nom), net(description), id)
  else ecrire('INSERT INTO categorie (nom, description, sens) VALUES (?, ?, ?)', nomme(nom), net(description), sens === 'revenu' ? 'revenu' : 'depense')
})

/** Les bilans scellés gardent la catégorie. Les opérations du Conseil en cours passent dans Divers ou Récoltes, à vérifier. */
export const archiverCategorie = async (id: number) => agir(() => {
  if (!ecrire('UPDATE categorie SET archive = 1 WHERE id = ? AND role IS NULL', id).changes) refuser('Cette catégorie est nécessaire au Fief.')
  ecrire(`UPDATE operation SET categorie_id = (SELECT d.id FROM categorie c JOIN categorie d ON d.role = CASE c.sens WHEN 'revenu' THEN 'recolte' ELSE 'divers' END WHERE c.id = operation.categorie_id), verifiee = 0, retenue = 0 WHERE categorie_id = ? AND ${OUVERTES}`, id)
})

export const reglerAdaptation = async (oui: boolean) => agir(() => { regler('adaptation', oui ? 'oui' : 'non') })

/** Efface les comptes, les relevés et les bilans, après une copie de sauvegarde. Garde les accès, les coffres, les catégories, le prêt et la mémoire des choix. */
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
    ecrire('DELETE FROM souvenir WHERE vers_compte_id IS NOT NULL OR coffre_id IN (SELECT id FROM coffre WHERE archive = 1)')
    ecrire('DELETE FROM regle WHERE categorie_id IS NULL')
    ecrire('UPDATE regle SET coffre_id = NULL, vers_compte_id = NULL')
    for (const t of ['mouvement', 'versement', 'total_categorie', 'part', 'solde', 'operation', 'releve', 'bilan', 'budget', 'compte']) ecrire(`DELETE FROM ${t}`)
    ecrire('DELETE FROM coffre WHERE archive = 1')
    ecrire('UPDATE coffre SET solde_initial = 0')
    ecrire("DELETE FROM reglage WHERE cle IN ('depart', 'etape_rattrapage', 'ancien_import')")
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
