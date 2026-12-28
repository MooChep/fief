import 'server-only'
import { redirect } from 'next/navigation'
import { exiger } from './auth'
import { calculer, projeter, tourActuel, type Resultat } from './calcul'
import { lire, lireUn, reglage } from './bd'
import { cleTiers } from './classement'
import type { Nature } from './releves'
import { plusJours, plusMois } from './outils'

export type Compte = { id: number; nom: string; type: 'courant' | 'livret' | 'saisi'; solde: number; numero: string | null; detaille: number }
export type Coffre = { id: number; nom: string; objectif: number; pourcentage: number; solde: number }
export type Categorie = { id: number; nom: string; description: string; sens: 'depense' | 'revenu'; role: 'serments' | 'bourses' | 'recolte' | 'divers' | 'maison' | null; archive: number }
export type Operation = {
  id: number; compteId: number; date: string; montant: number; libelle: string
  categorieId: number | null; coffreId: number | null; versCompteId: number | null; verifiee: number
  retenue: number; manuelle: number; nature: Nature
  /** Les opérations de même groupe viennent du même commerçant ou de la même personne. */
  groupe: string
}
export type Releve = { compteId: number; lues: number; detail: number; solde: number | null; du: string | null; au: string | null }
export type Bilan = { id: number; debut: string; fin: string; etape: number; scelleLe: string | null }

export const installe = () => reglage('depart') !== undefined
/** Le Fief a été fondé avant la lecture des relevés PDF : ses comptes ne peuvent pas être reconnus. */
export const ancienImport = () => reglage('ancien_import') !== undefined

/** En tête de chaque page du Fief : il faut être connecté et avoir rempli le point de départ. */
export async function entrer() {
  const u = await exiger()
  if (!installe()) redirect('/depart')
  return u
}

/** Avec les catégories supprimées, pour que les anciens bilans restent complets. */
export const toutesCategories = () => lire<Categorie>('SELECT id, nom, description, sens, role, archive FROM categorie ORDER BY sens, role IS NOT NULL, id')
export const categories = () => toutesCategories().filter((c) => !c.archive)
const role = (r: string) => lireUn<{ id: number }>('SELECT id FROM categorie WHERE role = ?', r)!.id

export const dernierScelle = () => lireUn<Bilan>('SELECT id, debut, fin, etape, scelle_le scelleLe FROM bilan WHERE scelle_le IS NOT NULL ORDER BY id DESC LIMIT 1')
/** Un seul bilan est ouvert en temps normal, plusieurs pendant un rattrapage. */
export const bilansOuverts = () => lire<Bilan>('SELECT id, debut, fin, etape, scelle_le scelleLe FROM bilan WHERE scelle_le IS NULL ORDER BY id')
export const bilanOuvert = (): Bilan | undefined => bilansOuverts()[0]
export const dernierJour = () => dernierScelle()?.fin ?? reglage('depart')!

/** Un compte courant suivi du premier au dernier jour du mois, comme Sumeria : le bilan attend la fin du mois. */
export const moisEntier = () => lire<{ au: string }>("SELECT max(r.au) au FROM releve r JOIN compte c ON c.id = r.compte_id WHERE c.type = 'courant' AND c.archive = 0 AND r.au IS NOT NULL GROUP BY c.id").some(({ au }) => plusJours(au, 1).endsWith('-01'))

/** Soldes des comptes au dernier bilan scellé. Les comptes archivés à zéro sont masqués. */
export function comptes(): Compte[] {
  const b = dernierScelle()
  return lire<Compte & { archive: number }>(
    'SELECT c.id, c.nom, c.type, c.archive, c.numero, c.detaille, COALESCE(s.final, c.solde_initial) solde FROM compte c LEFT JOIN solde s ON s.compte_id = c.id AND s.bilan_id = ? ORDER BY c.id', b?.id ?? 0,
  ).filter((c) => !c.archive || c.solde !== 0).map(({ archive: _, ...c }) => c)
}

export function coffres(): Coffre[] {
  return lire<Coffre & { archive: number }>(`
    SELECT c.id, c.nom, c.objectif, c.pourcentage, c.archive, c.solde_initial
      + COALESCE((SELECT sum(p.montant) FROM part p JOIN bilan b ON b.id = p.bilan_id WHERE p.coffre_id = c.id AND b.scelle_le IS NOT NULL), 0)
      + COALESCE((SELECT sum(o.montant) FROM operation o JOIN bilan b ON b.id = o.bilan_id WHERE o.coffre_id = c.id AND b.scelle_le IS NOT NULL), 0)
      + COALESCE((SELECT sum(m.montant) FROM mouvement m WHERE m.vers_id = c.id), 0) - COALESCE((SELECT sum(m.montant) FROM mouvement m WHERE m.de_id = c.id), 0) solde
    FROM coffre c ORDER BY c.id`).filter((c) => !c.archive || c.solde !== 0).map(({ archive: _, ...c }) => c)
}

/** L'argent parti d'un compte et pas encore arrivé sur l'autre, au dernier bilan scellé. */
const enChemin = () => lireUn<{ m: number | null }>('SELECT en_chemin m FROM bilan WHERE scelle_le IS NOT NULL ORDER BY id DESC LIMIT 1')?.m ?? lireUn<{ m: number }>(`
  SELECT COALESCE(-sum(o.montant), 0) m FROM operation o JOIN bilan b ON b.id = o.bilan_id JOIN compte v ON v.id = o.vers_compte_id
  WHERE b.scelle_le IS NOT NULL AND v.detaille = 1`)!.m

export type Conseil = {
  bilan: Bilan; comptes: (Compte & { saisi: number | null })[]; coffres: Coffre[]; categories: Categorie[]
  operations: Operation[]; releves: Releve[]; calcul: Resultat
  dernier: boolean; adaptation: boolean
}

/** Le mode d'adaptation affiche la traduction des noms médiévaux pendant l'import. */
export const adaptation = () => reglage('adaptation') !== 'non'

/** Les bilans ouverts, dans l'ordre. Chacun repart des soldes calculés par le précédent, même s'il n'est pas encore scellé. */
export function conseils(): Conseil[] {
  const ouverts = bilansOuverts()
  if (!ouverts.length) return []
  const cats = categories(), revenus = lire<{ id: number }>("SELECT id FROM categorie WHERE sens = 'revenu'").map((c) => c.id), traduire = adaptation()
  let avant = comptes(), coffresAvant = coffres(), chemin = enChemin()
  return ouverts.map((bilan, i) => {
    const saisis = new Map(lire<{ id: number; saisi: number | null }>('SELECT compte_id id, saisi FROM solde WHERE bilan_id = ?', bilan.id).map((s) => [s.id, s.saisi]))
    const parts = new Map(lire<{ id: number; p: number }>('SELECT coffre_id id, pourcentage p FROM part WHERE bilan_id = ?', bilan.id).map((p) => [p.id, p.p]))
    const releves = lire<Releve>('SELECT compte_id compteId, lues, detail, solde_banque solde, du, au FROM releve WHERE bilan_id = ?', bilan.id)
    const lesComptes = avant.map((c) => ({ ...c, saisi: saisis.get(c.id) ?? releves.find((r) => r.compteId === c.id)?.solde ?? null }))
    const lesCoffres = coffresAvant.map((c) => ({ ...c, pourcentage: parts.get(c.id) ?? 0 }))
    const operations = lire<Operation & { tiers: string }>("SELECT id, compte_id compteId, date, montant, libelle, tiers, nature, categorie_id categorieId, coffre_id coffreId, vers_compte_id versCompteId, verifiee, retenue, (cle LIKE 'main|%' OR cle LIKE 'ecart|%') manuelle FROM operation WHERE bilan_id = ? ORDER BY date, id", bilan.id).map(({ tiers, ...o }) => {
      const cle = cleTiers(tiers, o.nature)
      return { ...o, groupe: cle ? `${o.montant > 0 ? '+' : '-'} ${cle}` : `n° ${o.id}` }
    })
    const calcul = calculer({
      comptes: lesComptes.map((c) => ({ id: c.id, detaille: !!c.detaille, avant: c.solde, saisi: c.saisi })), operations,
      coffres: lesCoffres.map((c) => ({ id: c.id, avant: c.solde, pourcentage: c.pourcentage })),
      revenus, maison: role('maison'), bourses: role('bourses'), recolte: role('recolte'), enCheminAvant: chemin,
    })
    avant = avant.map((c) => ({ ...c, solde: calcul.final[c.id] }))
    coffresAvant = coffresAvant.map((c) => ({ ...c, solde: calcul.coffres[c.id] }))
    chemin = calcul.enChemin
    return {
      bilan, comptes: lesComptes, coffres: lesCoffres, categories: cats, operations, calcul, dernier: i === ouverts.length - 1, adaptation: traduire, releves }
  })
}
export const conseil = (): Conseil | null => conseils()[0] ?? null

export type Mouvement = { id: number; date: string; de: string; vers: string; montant: number }
export const mouvements = () => lire<Mouvement>('SELECT m.id, m.date, d.nom de, v.nom vers, m.montant FROM mouvement m JOIN coffre d ON d.id = m.de_id JOIN coffre v ON v.id = m.vers_id ORDER BY m.id DESC LIMIT 20')

export type VieCoffre = { id: number; nom: string; rang: number; debut: string; ferme: string | null; points: { date: string; montant: number }[] }

/** Le montant de chaque coffre dans le temps, de sa création à sa suppression. */
export function vieCoffres(): VieCoffre[] {
  const depart = reglage('depart')!
  const tous = lire<{ id: number; nom: string; initial: number; cree: string | null; ferme: string | null }>('SELECT id, nom, solde_initial initial, cree_le cree, ferme_le ferme FROM coffre ORDER BY id')
  const faits = lire<{ c: number; date: string; m: number }>(`
    SELECT p.coffre_id c, b.fin date, p.montant m FROM part p JOIN bilan b ON b.id = p.bilan_id WHERE b.scelle_le IS NOT NULL AND p.montant <> 0
    UNION ALL SELECT o.coffre_id, b.fin, o.montant FROM operation o JOIN bilan b ON b.id = o.bilan_id WHERE b.scelle_le IS NOT NULL AND o.coffre_id IS NOT NULL
    UNION ALL SELECT vers_id, date, montant FROM mouvement UNION ALL SELECT de_id, date, -montant FROM mouvement`)
  const vies = tous.map((c) => {
    const siens = faits.filter((f) => f.c === c.id)
    // Un coffre créé pendant un rattrapage peut recevoir de l'argent pour un mois antérieur à sa création.
    return { ...c, siens, debut: [c.cree ?? depart, ...siens.map((f) => f.date)].sort()[0] }
  })
  const dates = [...new Set([depart, dernierJour(), ...vies.flatMap((v) => [v.debut, ...(v.ferme ? [v.ferme] : []), ...v.siens.map((f) => f.date)])])].sort()
  return vies.map((v, rang) => ({
    id: v.id, nom: v.nom, rang, debut: v.debut, ferme: v.ferme,
    points: dates.filter((d) => d >= v.debut && (!v.ferme || d <= v.ferme)).map((date) => ({ date, montant: v.initial + v.siens.filter((f) => f.date <= date).reduce((s, f) => s + f.m, 0) })),
  }))
}

export type PretRecu = { id: number; date: string; libelle: string; montant: number }
/** L'achat de la maison, tel que lu dans les relevés : prêts reçus et sommes payées. */
export const achatMaison = () => lire<PretRecu>("SELECT o.id, o.date, o.libelle, o.montant FROM operation o JOIN categorie c ON c.id = o.categorie_id WHERE c.role = 'maison' ORDER BY o.date, o.id")

export type Preteur = { id: number; nom: string; montant: number; rang: number; du: number; actuel: boolean; debut: string | null; fin: string | null }
export type Serments = { mensualite: number; total: number; du: number; fin: string | null; preteurs: Preteur[]; versements: { id: number; preteurId: number; date: string; montant: number; reste: number }[] }

export function serments(): Serments {
  const mensualite = Number(reglage('mensualite') ?? 0)
  const bruts = lire<{ id: number; nom: string; montant: number; rang: number; du: number }>('SELECT p.id, p.nom, p.montant, p.rang, p.montant - COALESCE((SELECT sum(v.montant) FROM versement v WHERE v.preteur_id = p.id), 0) du FROM preteur p ORDER BY p.rang, p.id')
  const calendrier = projeter(bruts, mensualite)
  const tour = new Set(tourActuel(bruts).map((p) => p.id))
  const dernier = lireUn<{ d: string | null }>('SELECT max(date) d FROM versement')!.d
  // Le premier versement à venir : un mois après le dernier, sinon la date de début du prêt.
  const prochain = dernier ? plusMois(dernier.slice(0, 7) + '-01', 1) : (reglage('pret_debut') ?? '2027-01') + '-01'
  const mois = (n: number | undefined) => (n ? plusMois(prochain, n - 1) : null)
  const total = bruts.reduce((s, p) => s + p.montant, 0), du = bruts.reduce((s, p) => s + p.du, 0)
  let reste = total
  const versements = lire<{ id: number; preteurId: number; date: string; montant: number }>('SELECT id, preteur_id preteurId, date, montant FROM versement ORDER BY date, id').map((v) => ({ ...v, reste: (reste -= v.montant) }))
  const fins = Object.values(calendrier).map((c) => c.fin)
  return {
    mensualite, total, du, fin: du > 0 && fins.length === bruts.filter((p) => p.du > 0).length ? mois(Math.max(...fins)) : null, versements: versements.reverse(),
    preteurs: bruts.map((p) => ({ ...p, actuel: tour.has(p.id), debut: mois(calendrier[p.id]?.debut), fin: mois(calendrier[p.id]?.fin) })),
  }
}

export type Historique = { id: number; debut: string; fin: string; recettes: number; depenses: number; maison: number; fortune: number; categories: Record<number, number> }

export function historique(): Historique[] {
  const totaux = lire<{ b: number; c: number; m: number }>('SELECT bilan_id b, categorie_id c, montant m FROM total_categorie')
  return lire<Omit<Historique, 'categories'>>("SELECT id, debut, fin, recettes, depenses, fortune, COALESCE((SELECT sum(o.montant) FROM operation o JOIN categorie c ON c.id = o.categorie_id WHERE o.bilan_id = bilan.id AND c.role = 'maison'), 0) maison FROM bilan WHERE scelle_le IS NOT NULL ORDER BY id").map((b) => ({
    ...b, categories: Object.fromEntries(totaux.filter((t) => t.b === b.id).map((t) => [t.c, t.m])),
  }))
}

export type Budget = { numero: number; mois: string; prevu: Record<number, number>; reel: Record<number, number> | null }

export type BudgetVu = 'passe' | 'actuel' | 'suivant'

/** Le budget demandé, avec celui du mois d'avant pour comparer. Tous les mois scellés restent visibles. Sans saisie, un budget reprend le précédent. */
export function budgets(demande: number) {
  const passe = historique(), n = passe.length + 1, ouvert = conseil(), premier = (iso: string) => iso.slice(0, 7) + '-01'
  const actuel = ouvert ? premier(ouvert.bilan.fin) : plusMois(premier(dernierJour()), 1)
  const liste: { numero: number; mois: string; genre: BudgetVu }[] = [...passe.map((b, i) => ({ numero: i + 1, mois: premier(b.fin), genre: 'passe' as const })), { numero: n, mois: actuel, genre: 'actuel' }, { numero: n + 1, mois: plusMois(actuel, 1), genre: 'suivant' }]
  const lignes = lire<{ n: number; c: number; m: number }>('SELECT numero n, categorie_id c, montant m FROM budget ORDER BY numero')
  const mensualite = Number(reglage('mensualite') ?? 0), debutPret = reglage('pret_debut') ?? '', sermentsId = role('serments')
  const lireBudget = (numero: number): Budget | null => {
    const mois = liste[numero - 1]?.mois
    if (!mois) return null
    // Rien n'est prévu pour le prêt avant son premier versement.
    const prevu: Record<number, number> = { [sermentsId]: mois.slice(0, 7) >= debutPret ? mensualite : 0 }
    for (const l of lignes) if (l.n <= numero) prevu[l.c] = l.m
    return { numero, mois, prevu, reel: passe[numero - 1]?.categories ?? (numero === n ? (ouvert?.calcul.parCategorie ?? null) : null) }
  }
  const moyennes: Record<number, number> = {}, recents = passe.slice(-3)
  for (const b of recents) for (const [c, m] of Object.entries(b.categories)) moyennes[Number(c)] = (moyennes[Number(c)] ?? 0) + m
  for (const c in moyennes) moyennes[c] = Math.round(moyennes[c] / recents.length)
  const budget = lireBudget(demande) ?? lireBudget(n)!, scelle = passe[budget.numero - 1]
  return {
    budget, avant: lireBudget(budget.numero - 1), liste, moyennes,
    operations: scelle ? lire<{ id: number; date: string; libelle: string; montant: number; categorieId: number }>('SELECT id, date, libelle, montant, categorie_id categorieId FROM operation WHERE bilan_id = ? AND categorie_id IS NOT NULL ORDER BY abs(montant) DESC, id', scelle.id) : [],
  }
}

export type Sortie = { coffre: string; montant: number; date: string; libelle: string; autres: number }
/** Les dépenses payées directement par un coffre, par bilan scellé, remboursements déduits. */
export function sortiesCoffres(): Map<number, Sortie[]> {
  const r = new Map<number, Sortie[]>()
  for (const { bilan, ...s } of lire<Sortie & { bilan: number }>(`
    SELECT o.bilan_id bilan, c.nom coffre, sum(o.montant) montant, count(*) - 1 autres,
      (SELECT x.date FROM operation x WHERE x.bilan_id = o.bilan_id AND x.coffre_id = o.coffre_id ORDER BY x.montant, x.id LIMIT 1) date,
      (SELECT x.libelle FROM operation x WHERE x.bilan_id = o.bilan_id AND x.coffre_id = o.coffre_id ORDER BY x.montant, x.id LIMIT 1) libelle
    FROM operation o JOIN bilan b ON b.id = o.bilan_id JOIN coffre c ON c.id = o.coffre_id WHERE b.scelle_le IS NOT NULL GROUP BY o.bilan_id, o.coffre_id HAVING sum(o.montant) < 0 ORDER BY montant`)) r.set(bilan, [...(r.get(bilan) ?? []), s])
  return r
}
