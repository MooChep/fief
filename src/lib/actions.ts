'use server'

import { timingSafeEqual } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { bloque, chiffrer, codeInvitation, exiger, fermerSession, MAX_COMPTES, nombreComptes, ouvrirSession, rater, reussir, verifier } from './auth'
import { bd, ecrire, lire, lireUn, regler, sauvegarder } from './bd'
import { partager, verser } from './calcul'
import { categorieProbable, compteVise, motif, paires } from './classement'
import { bilanOuvert, categories, coffres, comptes, conseil, dernierJour, dernierScelle, installe, serments, type Conseil } from './etat'
import { decoder, lireOfx, type ReleveOfx } from './ofx'
import { aujourdhui, dateFr, estDate } from './outils'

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
  ['Divers', 'le reste', 'depense', null],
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
    d.coffres.forEach((c, i) => ecrire('INSERT INTO coffre (nom, objectif, solde_initial, pourcentage) VALUES (?, ?, ?, ?)', nomme(c.nom), argent(c.objectif), parts[i], c.pourcentage))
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

export async function ouvrirConseil(fin: string): Promise<Reponse> {
  return agir(() => {
    if (bilanOuvert()) return
    const debut = dernierJour()
    if (!estDate(fin) || fin > aujourdhui()) refuser('La date du bilan doit être passée ou celle d’aujourd’hui.')
    if (fin <= debut) refuser(`Le bilan doit se terminer après le ${dateFr(debut, true)}.`)
    const { lastInsertRowid: id } = ecrire('INSERT INTO bilan (debut, fin) VALUES (?, ?)', debut, fin)
    for (const c of coffres()) ecrire('INSERT INTO part (bilan_id, coffre_id, pourcentage) VALUES (?, ?, ?)', id, c.id, c.pourcentage)
  })
}

export const abandonnerConseil = async () => agir(() => { ecrire('DELETE FROM bilan WHERE id = ?', enCours().id) })

/** Ce qui empêche de quitter une étape vers la suivante, ou null si tout est en ordre. */
function manque(c: Conseil, etape: number): string | null {
  const k = c.calcul
  if (etape === 0 && c.comptes.some((x) => x.type === 'courant' && !c.releves.some((y) => y.compteId === x.id))) return 'Il manque un relevé.'
  if (etape === 1 && c.comptes.some((x) => x.type === 'saisi' && x.saisi === null)) return 'Indiquez combien il reste dans chaque bourse.'
  if (etape === 2 && c.operations.some((o) => !o.verifiee)) return 'Il reste des opérations à vérifier.'
  if (etape === 4 && k.pourcentages !== 100) return 'Le partage doit faire 100 %.'
  if (etape === 4 && Object.values(k.coffres).some((v) => v < 0)) return 'Un coffre passerait sous zéro. Revoyez le partage.'
  return null
}

function avancer(etape: number) {
  const c = conseil() ?? refuser('Aucun Conseil n’est ouvert.')
  if (!Number.isInteger(etape) || etape < 0 || etape > 5) refuser('Étape inconnue.')
  for (let i = 0; i < etape; i++) {
    const m = manque(c, i)
    if (m) refuser(m)
  }
  ecrire('UPDATE bilan SET etape = ? WHERE id = ?', etape, c.bilan.id)
}
export const allerEtape = async (etape: number) => agir(() => avancer(etape))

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
    const bilan = enCours()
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
    let lues = 0, connues = 0, reportees = 0, apres = 0
    const vues = new Map<string, number>()
    for (const o of releve.operations) {
      const base = `${o.date}|${o.montant}|${o.libelle}`, n = vues.get(base) ?? 0
      vues.set(base, n + 1)
      if (o.date <= depart) continue
      if (o.date > bilan.fin) { reportees++; apres += o.montant; continue }
      const cle = `${base}|${n}`
      const connue = lireUn<{ bilan_id: number }>('SELECT bilan_id FROM operation WHERE compte_id = ? AND (cle = ? OR (fitid = ? AND date = ? AND montant = ?))', compte.id, cle, o.fitid, o.date, o.montant)
      if (connue) { if (connue.bilan_id !== bilan.id) connues++; continue }

      let categorie: number | null = null, coffre: number | null = null, vers: number | null = null, verifiee = 0
      const regle = lireUn<{ categorie_id: number | null; coffre_id: number | null; vers_compte_id: number | null }>(`
        SELECT r.* FROM regle r LEFT JOIN categorie c ON c.id = r.categorie_id LEFT JOIN coffre k ON k.id = r.coffre_id LEFT JOIN compte v ON v.id = r.vers_compte_id
        WHERE r.motif = ? AND COALESCE(c.archive, k.archive, v.archive, 0) = 0 AND COALESCE(r.categorie_id, r.coffre_id, r.vers_compte_id) IS NOT NULL`, cleRegle(o.libelle, o.montant))
      const vise = compteVise(o.libelle, lesComptes, compte.id), probable = cats.get(categorieProbable(o.libelle, o.montant) ?? '')
      if (regle && regle.vers_compte_id !== compte.id) { categorie = regle.categorie_id; coffre = regle.coffre_id; vers = regle.vers_compte_id; verifiee = 1 }
      else if (vise) { vers = vise; verifiee = 1 }
      else if (probable) { categorie = probable; verifiee = 1 }
      else if (du > 0 && mensualite > 0 && o.montant === -mensualite && /VIR/i.test(o.libelle)) categorie = sermentsId
      else categorie = o.montant > 0 ? recolte : cats.get('Divers') ?? categories().find((c) => c.sens === 'depense' && !c.role)?.id ?? null
      ecrire('INSERT INTO operation (bilan_id, compte_id, date, montant, libelle, fitid, cle, categorie_id, coffre_id, vers_compte_id, verifiee) VALUES (?,?,?,?,?,?,?,?,?,?,?)', bilan.id, compte.id, o.date, o.montant, o.libelle, o.fitid, cle, categorie, coffre, vers, verifiee)
      lues++
    }

    // Virements entre les deux comptes courants, y compris si l'autre relevé vient d'arriver.
    const seules = lire<{ id: number; compteId: number; date: string; montant: number; libelle: string }>('SELECT id, compte_id compteId, date, montant, libelle FROM operation WHERE bilan_id = ? AND vers_compte_id IS NULL AND coffre_id IS NULL', bilan.id)
    for (const [a, b] of paires(seules))
      for (const [o, v] of [[a, b], [b, a]]) ecrire('UPDATE operation SET categorie_id = NULL, vers_compte_id = ?, verifiee = 1 WHERE id = ?', v.compteId, o.id)

    ecrire(`INSERT INTO releve VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET lues = lues + excluded.lues, connues = excluded.connues, reportees = excluded.reportees, solde_banque = excluded.solde_banque`,
      bilan.id, compte.id, lues, connues, reportees, releve.solde === null ? null : releve.solde - apres)
  })
}

/** Un même marchand peut débiter et rembourser : la règle dépend aussi du sens. */
const cleRegle = (libelle: string, montant: number) => `${montant > 0 ? '+' : '-'} ${motif(libelle)}`

export const passerReleve = async (compteId: number) => agir(() => {
  if (!lireUn("SELECT 1 FROM compte WHERE id = ? AND type = 'courant'", compteId)) refuser('Compte inconnu.')
  ecrire('INSERT INTO releve VALUES (?, ?, 0, 0, 0, NULL) ON CONFLICT DO NOTHING', enCours().id, compteId)
})

export const saisirSolde = async (compteId: number, montant: number | null) => agir(() => {
  if (!lireUn("SELECT 1 FROM compte WHERE id = ? AND type <> 'courant'", compteId)) refuser('Compte inconnu.')
  ecrire('INSERT INTO solde (bilan_id, compte_id, saisi) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET saisi = excluded.saisi', enCours().id, compteId, montant === null ? null : argent(montant))
})

/** Choix d'une ligne : « cat:3 », « cof:2 » ou « cpt:4 ». Le choix est retenu pour les prochains mois. */
export const classer = async (id: number, choix: string) => agir(() => {
  const o = lireUn<{ libelle: string; montant: number; compte_id: number }>('SELECT libelle, montant, compte_id FROM operation WHERE id = ? AND bilan_id = ?', id, enCours().id) ?? refuser('Opération inconnue.')
  const [genre, n] = choix.split(':'), cible = Number(n)
  const table = { cat: 'categorie', cof: 'coffre', cpt: 'compte' }[genre] ?? refuser('Choix inconnu.')
  if (!lireUn(`SELECT 1 FROM ${table} WHERE id = ?`, cible) || (genre === 'cpt' && cible === o.compte_id)) refuser('Choix inconnu.')
  const valeurs = [genre === 'cat' ? cible : null, genre === 'cof' ? cible : null, genre === 'cpt' ? cible : null]
  ecrire('UPDATE operation SET categorie_id = ?, coffre_id = ?, vers_compte_id = ?, verifiee = 1 WHERE id = ?', ...valeurs, id)
  // Un achat payé par un coffre est ponctuel : on ne l'apprend pas.
  if (genre !== 'cof' && motif(o.libelle)) ecrire('INSERT OR REPLACE INTO regle VALUES (?, ?, ?, ?)', cleRegle(o.libelle, o.montant), ...valeurs)
})

export const toutEstJuste = async () => agir(() => { ecrire('UPDATE operation SET verifiee = 1 WHERE bilan_id = ?', enCours().id) })

export const ajusterEcart = async (compteId: number) => agir(() => {
  const c = conseil() ?? refuser('Aucun Conseil n’est ouvert.')
  const banque = c.releves.find((r) => r.compteId === compteId)?.soldeBanque
  if (banque === null || banque === undefined) return
  const ecart = banque - c.calcul.attendu[compteId]
  if (!ecart) return
  const categorie = c.categories.find((x) => (ecart > 0 ? x.role === 'recolte' : x.nom === 'Divers')) ?? c.categories.find((x) => x.sens === (ecart > 0 ? 'revenu' : 'depense'))!
  ecrire('INSERT INTO operation (bilan_id, compte_id, date, montant, libelle, cle, categorie_id) VALUES (?, ?, ?, ?, ?, ?, ?)', c.bilan.id, compteId, c.bilan.fin, ecart, 'Écart avec la banque', `ecart|${c.bilan.id}|${Date.now()}`, categorie.id)
})

/** Enregistre tout le partage, puis change d'étape. */
export const repartir = async (parts: Record<number, number>, etape: number) => agir(() => {
  const b = enCours()
  for (const [id, p] of Object.entries(parts)) {
    if (!lireUn('SELECT 1 FROM coffre WHERE id = ?', Number(id))) refuser('Coffre inconnu.')
    ecrire('INSERT INTO part (bilan_id, coffre_id, pourcentage) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET pourcentage = excluded.pourcentage', b.id, Number(id), pourcent(p))
  }
  avancer(etape)
})

export async function sceller(): Promise<Reponse> {
  const r = await agir(() => {
    const c = conseil() ?? refuser('Aucun Conseil n’est ouvert.')
    const { calcul: k, bilan } = c
    for (let i = 0; i < 5; i++) {
      const m = manque(c, i)
      if (m) refuser(m)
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
  const { lastInsertRowid } = ecrire('INSERT INTO coffre (nom, objectif) VALUES (?, ?)', nomme(nom), argent(objectif))
  const b = bilanOuvert()
  if (b) ecrire('INSERT INTO part (bilan_id, coffre_id, pourcentage) VALUES (?, ?, 0)', b.id, lastInsertRowid)
  return { info: 'Coffre forgé. Donnez-lui sa part au prochain Conseil.' }
})

/** Vide un coffre dans un autre, puis le range. */
export const fermerCoffre = async (id: number, vers: number) => agir(() => {
  if (bilanOuvert()) refuser('Terminez d’abord le Conseil en cours.')
  const c = coffres().find((x) => x.id === id) ?? refuser('Coffre inconnu.')
  const cible = coffres().find((x) => x.id === vers && x.id !== id) ?? refuser('Choisissez le coffre qui reçoit l’argent.')
  ecrire('UPDATE coffre SET solde_initial = solde_initial - ?, pourcentage = 0, archive = 1 WHERE id = ?', c.solde, id)
  ecrire('UPDATE coffre SET solde_initial = solde_initial + ?, pourcentage = pourcentage + ?, archive = 0 WHERE id = ?', c.solde, c.pourcentage, cible.id)
})

export const enregistrerCompte = async (id: number | null, nom: string, type: string) => agir(() => {
  if (id !== null) { ecrire('UPDATE compte SET nom = ? WHERE id = ?', nomme(nom), id); return }
  if (!['livret', 'saisi'].includes(type)) refuser('Vous pouvez ajouter un livret ou une bourse.')
  ecrire('INSERT INTO compte (nom, type) VALUES (?, ?)', nomme(nom), type)
  return { info: 'Compte ajouté avec un solde de 0 €. Il se remplira avec vos virements.' }
})

export const enregistrerCategorie = async (id: number | null, nom: string, description: string) => agir(() => {
  if (id !== null) ecrire('UPDATE categorie SET nom = ?, description = ? WHERE id = ?', nomme(nom), net(description), id)
  else ecrire("INSERT INTO categorie (nom, description, sens) VALUES (?, ?, 'depense')", nomme(nom), net(description))
})

export const archiverCategorie = async (id: number) => agir(() => {
  const b = bilanOuvert()
  if (b && lireUn('SELECT 1 FROM operation WHERE bilan_id = ? AND categorie_id = ?', b.id, id)) refuser('Cette catégorie sert dans le Conseil en cours.')
  if (!ecrire('UPDATE categorie SET archive = 1 WHERE id = ? AND role IS NULL', id).changes) refuser('Cette catégorie est nécessaire au Fief.')
})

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
