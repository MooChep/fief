// Propose une catégorie pour chaque opération importée. La mémoire des choix passe avant les mots connus.
import type { Nature } from './releves'

export const sansAccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()

const STATION = /\b(STATIO\w*|CARBURANT|DAC|PETRO)\b/
// Les banques coupent les noms à 14 ou 16 lettres et ajoutent parfois la ville : ces enseignes sont ramenées à un seul nom.
const ENSEIGNES: [RegExp, string][] = [
  [/\bLECLERC\b/, 'LECLERC'], [/\b(MC ?DO|MC ?DONALD ?S?)\b/, 'MCDONALDS'], [/\bBURGER KING?\b/, 'BURGER KING'], [/\b(MAGASIN|SUPER|HYPER) ?U\b/, 'MAGASIN U'],
  [/\bLEROY MER\w*/, 'LEROY MERLIN'], [/\bREVOLUT\b/, 'REVOLUT'], [/\bCARREFOUR\b/, 'CARREFOUR'], [/\bINTERMARCHE\b/, 'INTERMARCHE'], [/\bAMAZON\b/, 'AMAZON'], [/\bEMMAUS\b/, 'EMMAUS'],
]
const VIDES = /\b(M|MR|MME|MLE|MLLE|OU|DE|DU|DES|LA|LE|LES|A|POUR|SARL|SAS|SA|EUR|REF|FACTURE|COMPTE|DEFAULT|JANVIER|FEVRIER|MARS|AVRIL|MAI|JUIN|JUILLET|AOUT|SEPTEMBRE|OCTOBRE|NOVEMBRE|DECEMBRE)\b/g

/** Le nom stable d'un commerçant ou d'une personne : sans dates, numéros, ville ni intermédiaire de paiement. */
export function cleTiers(tiers: string, nature: Nature): string {
  if (nature === 'cheque') return ''
  if (tiers.startsWith('ANONYME:')) return tiers
  let s = sansAccent(tiers)
  if (nature === 'carte') {
    // « SUMUP *BOULANGERIE » ou « ADEO*LEROY MER » : le vrai commerçant suit l'étoile.
    s = s.replace(/^[^*]{2,10}\*+ ?(?=[A-Z]{2})/, '')
    for (const [motif, nom] of ENSEIGNES) if (motif.test(s.replace(/[^A-Z0-9]+/g, ' '))) return STATION.test(s) ? `${nom} STATION` : nom
  }
  const net = s.replace(/[^A-Z0-9]+/g, ' ').replace(/\S*\d\S*/g, ' ').replace(VIDES, ' ').replace(/\s+/g, ' ').trim()
  // Une initiale isolée vient d'un nom coupé par la banque.
  return net.replace(/ [A-Z]$/, '')
}

const mots = (cle: string) => [...new Set(cle.split(' ').filter((m) => m.length > 2))]

/** Deux noms coupés différemment désignent-ils le même commerçant, ou la même personne ? */
export function ressemble(a: string, b: string, nature: Nature): boolean {
  if (!a || !b) return false
  if (a === b) return true
  if (nature === 'carte') {
    if (STATION.test(a) !== STATION.test(b)) return false
    const x = a.replace(/ /g, ''), y = b.replace(/ /g, '')
    let n = 0
    while (n < x.length && x[n] === y[n]) n++
    return n >= 7 && n >= 0.6 * Math.min(x.length, y.length)
  }
  const x = mots(a), y = mots(b), communs = x.filter((m) => y.includes(m)).length
  return communs >= 2 && communs >= 0.6 * Math.min(x.length, y.length)
}

export type Souvenir = { cle: string; sens: number; nature: Nature; cible: string }

/**
 * Cherche dans les choix passés, du plus récent au plus ancien.
 * « sur » : les trois derniers choix pour ce nom sont identiques. Sinon, le plus fréquent est seulement proposé.
 */
export function rappeler(o: { cle: string; montant: number; nature: Nature }, souvenirs: Souvenir[]): { cible: string; sur: boolean } | null {
  if (!o.cle) return null
  const memes = souvenirs.filter((s) => s.sens === Math.sign(o.montant) && (s.nature === 'carte') === (o.nature === 'carte'))
  const exacts = memes.filter((s) => s.cle === o.cle), proches = exacts.length ? exacts : memes.filter((s) => ressemble(s.cle, o.cle, o.nature))
  if (!proches.length) return null
  const recents = proches.slice(0, 3), compte = new Map<string, number>()
  for (const s of recents) compte.set(s.cible, (compte.get(s.cible) ?? 0) + 1)
  const [cible] = [...compte].sort((a, b) => b[1] - a[1])[0]
  // Une même personne peut envoyer de l'argent pour des raisons différentes : un nom seulement proche est à confirmer.
  return { cible, sur: compte.size === 1 && (exacts.length > 0 || o.nature === 'carte') }
}

const MOTS: [string, RegExp][] = [
  ['Taverne et loisirs', /\b(RESTAURANT|BRASSERIE|CAFE|BAR|MC ?DO|MC ?DONALD ?S?|BURGER|KEBAB|PIZZA|PIZZERIA|SUSHI|WOK|DELIVEROO|UBER ?EATS|BOWLING|CINEMA|NETFLIX|SPOTIFY|DEEZER|DISNEY|STEAM|FNAC|OUEST FRANCE)\b/],
  ['Montures et routes', /\b(TOTAL ?ENERGIES|TOTAL|ESSO|SHELL|AVIA|STATION|STATIO\w*|CARBURANT|DAC|PETRO|SNCF|RATP|BLABLACAR|UBER|PARKING|PARKG|PEAGE|VINCI|COFIROUTE|ASF|NORAUTO|MIDAS|GARAGE|TAN)\b/],
  ['Victuailles', /\b(CARREFOUR|LECLERC|AUCHAN|LIDL|ALDI|INTERMARCHE|(MAGASIN|SUPER|HYPER) ?U|U EXPRESS|MONOPRIX|CASINO|FRANPRIX|PICARD|BIOCOOP|GRAND FRAIS|BOULANGERIE|BOUCHERIE|MARCHE|SUPERMARCHE|SUPERETTE)\b/],
  ['Apothicaire', /\b(PHARMACIE|PHARMA|PHIE|DOCTEUR|DR|MEDECIN|DENTISTE|LABORATOIRE|OPTICIEN|MUTUELLE|CLINIQUE|HOPITAL)\b/],
  ['Logis', /\b(EDF|ENGIE|ENEDIS|ELECTRICITE|VEOLIA|SAUR|SUEZ|EAU|LOYER|SYNDIC|FREE|ORANGE|SFR|BOUYGUES|SOSH|INTERNET|ASSURANCE|MAIF|MACIF|MAAF|MATMUT|GMF|IKEA|LEROY MER\w*|CASTORAMA|BRICO|BRICOMARCHE|BUT)\b/],
  ['Récoltes', /\b(SALAIRE|PAIE|PAYE|CAF|REMUNERATION|FRANCE TRAVAIL|CPAM|AMELI|DGFIP)\b/],
]

export function categorieProbable(tiers: string, montant: number): string | null {
  const l = sansAccent(tiers).replace(/[^A-Z0-9]+/g, ' ')
  // « UBER EATS » est un repas, pas un trajet : l'ordre de la liste compte.
  for (const [nom, motif] of MOTS) if (motif.test(l) && (nom === 'Récoltes') === montant > 0) return nom
  return null
}

/** Un prêt reçu de la famille, ou le virement au notaire. */
export function achatMaison(o: { libelle: string; montant: number; nature: Nature }): boolean {
  if (o.nature !== 'virement') return false
  const l = sansAccent(o.libelle)
  return o.montant > 0 ? /\bPR.{0,2}T\b.*\b(PERSONNEL|MAISON|LOGEMENT|IMMO\w*)\b/.test(l) : o.montant <= -1000000 && /\b(VENTE|NOTAIRES?|NOTARIALE?S?|ACQUISITION)\b/.test(l)
}

type CompteSimple = { id: number; nom: string; type: string }

/** Repère un virement vers un compte sans détail : Revolut, espèces retirées ou livret dont on ne lit que le solde. */
export function compteVise(o: { libelle: string; nature: Nature }, comptes: CompteSimple[]): number | null {
  const l = sansAccent(o.libelle), seul = (liste: CompteSimple[]) => (liste.length === 1 ? liste[0].id : null)
  if (o.nature === 'especes' || /\b(RETRAIT|DAB)\b/.test(l)) return seul(comptes.filter((c) => c.type === 'saisi' && /HORS|ESPECE|BOURSE|LIQUIDE/.test(sansAccent(c.nom))))
  if (/\bREVOLUT\b/.test(l)) return seul(comptes.filter((c) => /REVOLUT/.test(sansAccent(c.nom))))
  if (o.nature !== 'virement') return null
  const [, livret] = l.match(/\bLIVRET (A|JEUNE|BLEU)\b/) ?? []
  return livret ? seul(comptes.filter((c) => new RegExp(`LIVRET ${livret}\\b`).test(sansAccent(c.nom)))) : null
}

export type CompteSuivi = { id: number; iban: string | null; titulaire: string; intitule: string; type: string; /** Fin du dernier relevé lu. */ jusque: string | null }
export type Candidat = { id: number; compteId: number; date: string; montant: number; libelle: string; nature: Nature }

const ecartJours = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5

/** À quel point un libellé désigne un compte : 3 pour son IBAN, 2 pour son nom, 1 pour son titulaire, null s'il en désigne un autre. */
function designe(libelle: string, cible: CompteSuivi, comptes: CompteSuivi[]): number | null {
  const l = sansAccent(libelle)
  const iban = comptes.find((c) => c.iban && l.includes(c.iban))
  if (iban) return iban.id === cible.id ? 3 : null
  // Le Crédit Mutuel coupe le nom des comptes : « VIR LIVRET DE DEVELOPPEMENT DUR ».
  const nom = l.match(/^VIR ((?:C\/C|LIVRET|COMPTE) .{4,})$/)?.[1]
  if (nom) {
    const vises = comptes.filter((c) => sansAccent(c.intitule).startsWith(nom))
    if (vises.length) return vises.some((c) => c.id === cible.id) ? 2 : null
  }
  // Un compte à qui vous avez donné un nom, comme chez Sumeria.
  const nommes = comptes.filter((c) => c.intitule.length >= 4 && !/COMPTE|LIVRET|C\/C|PLAN|LDD/i.test(c.intitule) && ` ${l} `.includes(` ${sansAccent(c.intitule)} `))
  if (nommes.length) return nommes.some((c) => c.id === cible.id) ? 2 : null
  return cible.titulaire && new RegExp(`(^| )${sansAccent(cible.titulaire).replace(/[^A-Z ]/g, '.')}( |$)`).test(l) ? 1 : 0
}

/**
 * Relie les deux moitiés des virements entre vos comptes : montants opposés, à cinq jours près au plus.
 * « sur » : au moins un des deux libellés désigne l'autre compte ou son titulaire.
 */
export function paires(operations: Candidat[], comptes: CompteSuivi[]): { a: Candidat; b: Candidat; sur: boolean }[] {
  const suivi = new Map(comptes.map((c) => [c.id, c])), virements = operations.filter((o) => o.nature === 'virement' && suivi.has(o.compteId))
  const possibles: { a: Candidat; b: Candidat; points: number; jours: number }[] = []
  for (const a of virements.filter((o) => o.montant < 0)) for (const b of virements) {
    if (b.compteId === a.compteId || b.montant !== -a.montant) continue
    const jours = ecartJours(a.date, b.date), x = designe(a.libelle, suivi.get(b.compteId)!, comptes), y = designe(b.libelle, suivi.get(a.compteId)!, comptes)
    if (jours <= 5 && x !== null && y !== null && (x + y > 0 || jours <= 3)) possibles.push({ a, b, points: x + y, jours })
  }
  const prises = new Set<number>()
  return possibles.sort((x, y) => y.points - x.points || x.jours - y.jours).flatMap(({ a, b, points }) => {
    if (prises.has(a.id) || prises.has(b.id)) return []
    prises.add(a.id).add(b.id)
    return [{ a, b, sur: points > 0 }]
  })
}

/**
 * Un virement vers un compte suivi dont l'autre moitié n'est pas encore arrivée.
 * « sur » : le compte est nommé. Avec le seul nom du titulaire, son compte courant est proposé si ses relevés s'arrêtent avant ce virement.
 */
export function compteDesigne(o: Candidat, comptes: CompteSuivi[]): { compte: number; sur: boolean } | null {
  if (o.nature !== 'virement') return null
  const autres = comptes.filter((c) => c.id !== o.compteId).map((c) => ({ c, points: designe(o.libelle, c, comptes) ?? 0 }))
  const nommes = autres.filter((x) => x.points >= 2)
  if (nommes.length) return nommes.length === 1 ? { compte: nommes[0].c.id, sur: true } : null
  const siens = autres.filter((x) => x.points === 1 && x.c.type === 'courant')
  return siens.length === 1 && siens[0].c.jusque && ecartJours(o.date, siens[0].c.jusque) * (o.date > siens[0].c.jusque ? 1 : -1) >= -3 ? { compte: siens[0].c.id, sur: false } : null
}
