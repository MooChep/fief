// Propose une catégorie pour chaque opération importée.
export const sansAccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()

/** Garde la partie stable d'un libellé : sans dates, numéros de carte ni références. */
export function motif(libelle: string): string {
  return sansAccent(libelle)
    .replace(/\S*\d\S*/g, ' ')
    .replace(/[^A-Z ]/g, ' ')
    .replace(/\b(CB|CARTE|PAIEMENT|ACHAT|PAR|DU|DE|LE|LA|PSC|FACTURE)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const MOTS: [string, RegExp][] = [
  ['Victuailles', /\b(CARREFOUR|LECLERC|E ?LECLERC|AUCHAN|LIDL|ALDI|INTERMARCHE|SUPER ?U|HYPER ?U|U EXPRESS|MONOPRIX|CASINO|FRANPRIX|PICARD|BIOCOOP|GRAND FRAIS|BOULANGERIE|BOUCHERIE|MARCHE|SUPERMARCHE|SUPERETTE)\b/],
  ['Montures et routes', /\b(TOTAL ?ENERGIES|TOTAL|ESSO|SHELL|AVIA|STATION|SNCF|RATP|BLABLACAR|UBER|PARKING|PEAGE|VINCI|COFIROUTE|ASF|NORAUTO|MIDAS|GARAGE|TAN)\b/],
  ['Taverne et loisirs', /\b(RESTAURANT|BRASSERIE|CAFE|BAR|MC ?DO|MCDONALDS?|BURGER|KEBAB|PIZZA|SUSHI|DELIVEROO|UBER ?EATS|CINEMA|NETFLIX|SPOTIFY|DEEZER|DISNEY|STEAM|FNAC)\b/],
  ['Apothicaire', /\b(PHARMACIE|PHIE|DOCTEUR|DR|MEDECIN|DENTISTE|LABORATOIRE|OPTICIEN|MUTUELLE|CLINIQUE|HOPITAL)\b/],
  ['Logis', /\b(EDF|ENGIE|ENEDIS|ELECTRICITE|VEOLIA|SAUR|SUEZ|EAU|LOYER|SYNDIC|FREE|ORANGE|SFR|BOUYGUES|SOSH|INTERNET|ASSURANCE|MAIF|MACIF|MAAF|MATMUT|GMF|IKEA|LEROY MERLIN|CASTORAMA)\b/],
  ['Récoltes', /\b(SALAIRE|PAIE|PAYE|CAF|REMUNERATION|FRANCE TRAVAIL|CPAM|AMELI)\b/],
]

export function categorieProbable(libelle: string, montant: number): string | null {
  const l = sansAccent(libelle)
  // « UBER EATS » est un repas, pas un trajet : la catégorie des sorties est testée en premier.
  const ordre = [...MOTS].sort((a, b) => Number(b[0].startsWith('Taverne')) - Number(a[0].startsWith('Taverne')))
  for (const [nom, mots] of ordre) if (mots.test(l) && (nom === 'Récoltes') === montant > 0) return nom
  return null
}

type Compte = { id: number; nom: string; type: string }

/** Repère un virement vers Revolut, un livret ou de l'argent retiré au distributeur. */
export function compteVise(libelle: string, comptes: Compte[], source: number): number | null {
  const l = sansAccent(libelle)
  const autres = comptes.filter((c) => c.id !== source && c.type !== 'courant')
  const seul = (liste: Compte[]) => (liste.length === 1 ? liste[0].id : null)
  if (/\b(RETRAIT|DAB)\b/.test(l)) return seul(autres.filter((c) => c.type === 'saisi' && /HORS|ESPECE|BOURSE|LIQUIDE/.test(sansAccent(c.nom))))
  if (/\bREVOLUT\b/.test(l)) return seul(autres.filter((c) => /REVOLUT/.test(sansAccent(c.nom))))
  if (!/\b(VIR|VIREMENT|VERSEMENT|EPARGNE)\b/.test(l)) return null
  for (const [mot, nom] of [[/\bLIVRET A\b/, /LIVRET A\b/], [/\b(LDD|LDDS|DEVELOPPEMENT DURABLE)\b/, /LDD|DURABLE/], [/\bLEP\b/, /\bLEP\b|POPULAIRE/], [/\bPEL\b/, /\bPEL\b/], [/\bLIVRET\b/, /LIVRET/]] as const)
    if (mot.test(l)) return seul(autres.filter((c) => nom.test(sansAccent(c.nom))))
  return null
}

type Candidat = { id: number; compteId: number; date: string; montant: number; libelle: string }

/** Repère les virements entre les deux comptes courants : montants opposés, à cinq jours près au plus. */
export function paires(operations: Candidat[]): [Candidat, Candidat][] {
  const prises = new Set<number>(), resultat: [Candidat, Candidat][] = []
  const vir = (o: Candidat) => /\b(VIR|VIREMENT)\b/.test(sansAccent(o.libelle))
  for (const a of operations.filter((o) => o.montant < 0 && vir(o))) {
    const b = operations
      .filter((o) => !prises.has(o.id) && o.compteId !== a.compteId && o.montant === -a.montant && vir(o))
      .map((o) => ({ o, jours: Math.abs(Date.parse(o.date) - Date.parse(a.date)) / 864e5 }))
      .filter((x) => x.jours <= 5)
      .sort((x, y) => x.jours - y.jours)[0]?.o
    if (b) {
      prises.add(b.id)
      resultat.push([a, b])
    }
  }
  return resultat
}
