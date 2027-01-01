// Lecture des relevés de compte du Crédit Mutuel, de La Banque Postale et de Sumeria, à partir des lignes d'un PDF.
// Rien n'est deviné : chaque compte est refusé si l'ancien solde et les opérations ne donnent pas exactement le nouveau solde.
import type { Ligne } from './pdf'
import { dateFr, euros, plusJours } from './outils'

export type Nature = 'carte' | 'virement' | 'prelevement' | 'cheque' | 'especes' | 'autre'
export type OperationLue = { date: string; montant: number; libelle: string; tiers: string; nature: Nature }
export type CompteLu = {
  numero: string; nom: string; intitule: string; type: 'courant' | 'livret'; titulaire: string; iban: string | null
  /** Un compte sans détail n'a que son nouveau solde. */
  detail: boolean; du: string | null; ancien: number | null; au: string; nouveau: number; operations: OperationLue[]
}
export type Releve = { banque: string; edite: string; comptes: CompteLu[] }

export class ReleveRefuse extends Error {}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const dateLongue = (s: string) => {
  const m = s.match(/(\d{1,2})(?:er)? ([a-zéû]+) (\d{4})/i), mois = m ? MOIS.indexOf(m[2].toLowerCase()) + 1 : 0
  return m && mois ? `${m[3]}-${String(mois).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null
}
const dateChiffres = (s: string) => s.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, '$3-$2-$1')
const NOMBRE = String.raw`\d{1,3}(?:[ .\u00a0\u202f]?\d{3})*,\d{2}`
const MONTANT = new RegExp(`^${NOMBRE}$`), SOLDE_FINAL = new RegExp(`([+-]) ?(${NOMBRE})(?: \\S)?$`)
const enCentimes = (s: string) => Number(s.replace(/\D/g, ''))
const serrer = (s: string) => s.replace(/\s+/g, ' ').trim()
const texteDe = (l: Ligne) => serrer(l.morceaux.map((m) => m.texte).join(' '))

/** Nom simple d'un compte, à partir de celui de la banque. */
function nommer(intitule: string, banque: string): { nom: string; type: 'courant' | 'livret' } {
  if (/^(C\/C|COMPTE (COURANT|CHEQUE))/i.test(intitule)) return { nom: banque, type: 'courant' }
  for (const [motif, nom] of [[/D[EÉ]VELOPPEMENT DURABLE|LDD/i, 'LDDS'], [/LIVRET BLEU/i, 'Livret Bleu'], [/LIVRET JEUNE/i, 'Livret Jeune'], [/LIVRET A\b/i, 'Livret A'], [/POPULAIRE|\bLEP\b/i, 'LEP']] as const)
    if (motif.test(intitule)) return { nom: `${nom}, ${banque}`, type: 'livret' }
  return { nom: `${intitule.charAt(0).toUpperCase()}${intitule.slice(1).toLowerCase()}, ${banque}`, type: 'livret' }
}

const sansCarte = (s: string) => serrer(s.replace(/\bCARTE (?:NUMERO |NO )?\d+\b.*$/i, '').replace(/^EUR [\d ]+,\d\d$/, ''))

/** Sépare le genre d'opération et le nom du commerçant ou de la personne. Les lignes du libellé sont encore séparées. */
export function decouper(lignes: string[]): { tiers: string; nature: Nature } {
  const [premiere, seconde = ''] = lignes
  let m: RegExpMatchArray | null
  // Crédit Mutuel : la ville est sur la première ligne, le commerçant sur la seconde.
  if (/^(PAIEMENT (CB|PSC|MOB)|\d+ PAIEMENTS) \d{4}\b/.test(premiere)) return { nature: 'carte', tiers: sansCarte(seconde) || premiere }
  // La Banque Postale : le commerçant est suivi de la date de l'achat.
  if ((m = premiere.match(/^ACHAT CB (.*?)(?: \d\d\.\d\d\.\d\d.*)?$/))) return { nature: 'carte', tiers: m[1] }
  if (/^(REMISE DE CHEQUE|REM CH|CHEQUE|CHQ)/.test(premiere)) return { nature: 'cheque', tiers: 'CHEQUE' }
  if (/^(RETRAIT|VERSEMENT)/.test(premiere)) return { nature: 'especes', tiers: premiere }
  if ((m = premiere.match(/^(?:PRLV(?: SEPA)?|PRELEVEMENT(?: DE)?) (.*)$/))) return { nature: 'prelevement', tiers: m[1] || seconde }
  if ((m = premiere.match(/^(?:VIREMENT|VIR)\b(?: (?:INSTANTANE|INST|WERO|PERMANENT|SEPA))*(?: (?:DE|A|POUR)(?= |$))? ?(.*)$/))) return { nature: 'virement', tiers: m[1] || seconde }
  return { nature: 'autre', tiers: premiere }
}

/** Libellé lisible : sans numéro de carte ni références bancaires. */
const nettoyer = (lignes: string[]) => serrer(lignes.map(sansCarte).join(' ').replace(/\b(REFERENCE|MANDAT|IDENT|ICS|RUM) ?: ?\S+/g, '').replace(/\bDATE DE VALEUR \d\d \d\d \d{4}\b/g, '')).slice(0, 240)

type EnCours = CompteLu & { ferme: boolean }

const verifier = (c: { nom: string; ancien: number | null; nouveau: number; au: string; operations: OperationLue[] }) => {
  const ecart = c.nouveau - (c.ancien ?? 0) - c.operations.reduce((s, o) => s + o.montant, 0)
  if (ecart) throw new ReleveRefuse(`${c.nom}, relevé du ${dateFr(c.au, true)} : les opérations lues ne donnent pas le nouveau solde (écart de ${euros(Math.abs(ecart))}). Rien n’a été importé.`)
}

/** Sumeria : un seul compte, du premier au dernier jour du mois, avec le nom du commerçant après les deux-points. */
function interpreterSumeria(lignes: Ligne[], textes: string[]): Releve {
  const cherche = (motif: RegExp) => textes.map((t) => t.match(motif)?.[1]).find(Boolean) ?? ''
  const numero = cherche(/^N° de compte : (\d+)$/), montantDe = (s: string) => Number(s.replace(/[^\d-]/g, ''))
  const soldes = textes.flatMap((t) => { const m = t.match(/^Solde confirmé du compte au (\d\d\/\d\d\/\d{4}) : ([−-]? ?[\d ,.\u00a0\u202f]*\d[.,]\d\d) ?€$/); return m ? [{ date: dateChiffres(m[1]), solde: montantDe(m[2].replace('−', '-')) }] : [] })
  if (!numero || soldes.length !== 2) throw new ReleveRefuse('Ce relevé Sumeria est incomplet : il manque une page ou un solde.')
  const [debut, fin] = soldes, operations: OperationLue[] = []
  let separation = 0, brouillon: { date: string; montant: number; texte: string; reference: string; page: number; y: number } | null = null
  const poser = () => {
    if (!brouillon) return
    const { date, montant, texte, reference } = brouillon
    let m: RegExpMatchArray | null, nature: Nature = 'autre', tiers = texte
    if ((m = texte.match(/^(?:Paiement|Retrait) carte \d+ : (.+)$/i))) { nature = /^Retrait/i.test(texte) ? 'especes' : 'carte'; tiers = m[1] }
    else if ((m = texte.match(/^Remboursement de (.+?) sur carte \d+$/i))) { nature = 'carte'; tiers = m[1] }
    else if ((m = texte.match(/^Virement .*?(?:reçu de|vers|envoyé à|émis vers|à) (.+)$/i))) { nature = 'virement'; tiers = m[1].replace(/ pour ".*"$/, '') }
    else if ((m = texte.match(/^Prélèvement automatique : ?(.*)$/i))) {
      nature = 'prelevement'
      // Sans nom, le créancier se reconnaît à son identifiant bancaire, sinon au montant.
      tiers = m[1] || `ANONYME:${reference.match(/^[A-Z]{2}\d\d[A-Z\d]{3}\w+$/)?.[0] ?? Math.abs(montant)}`
    }
    operations.push({ date, montant, nature, tiers, libelle: tiers.startsWith('ANONYME:') ? 'Prélèvement automatique, créancier non précisé par Sumeria' : serrer(texte.replace(/ pour ""$/, '').replace(/ carte \d+(?= :|$)/, ' carte')) })
    brouillon = null
  }
  lignes.forEach((l, i) => {
    const t = textes[i], debit = l.morceaux.find((x) => x.texte === 'Débit'), credit = l.morceaux.find((x) => x.texte === 'Crédit')
    if (debit && credit) { poser(); separation = (debit.fin + credit.x) / 2; return }
    // La description est parfois coupée en plusieurs morceaux par de grands espaces.
    const [date] = l.morceaux, description = l.morceaux.slice(2, -2), valeur = l.morceaux[l.morceaux.length - 2]
    if (separation && l.morceaux.length >= 5 && /^\d\d\/\d\d$/.test(date.texte) && /\d[.,]\d\d$/.test(valeur.texte)) {
      poser()
      const [jour, mois] = date.texte.split('/'), annee = [debut.date.slice(0, 4), fin.date.slice(0, 4)].find((a) => `${a}-${mois}-${jour}` >= debut.date && `${a}-${mois}-${jour}` <= fin.date) ?? fin.date.slice(0, 4)
      brouillon = { date: `${annee}-${mois}-${jour}`, montant: Math.abs(montantDe(valeur.texte)) * (valeur.x > separation ? 1 : -1), texte: serrer(description.map((x) => x.texte).join(' ')), reference: '', page: l.page, y: l.y }
    } else if (brouillon && l.page === brouillon.page && brouillon.y - l.y < 14 && l.morceaux[0].x > 150) {
      brouillon.y = l.y
      const externe = t.match(/^Réf\. externe : ?(.*)$/)
      if (externe) brouillon.reference = externe[1] || 'suite'
      else if (brouillon.reference === 'suite') brouillon.reference = t
      else if (/^Réf\./.test(t)) brouillon.reference ||= 'aucune'
      else if (!brouillon.reference) brouillon.texte = serrer(`${brouillon.texte} ${t}`)
    } else poser()
  })
  poser()
  const compte: CompteLu = { numero, nom: 'Sumeria', intitule: cherche(/^Intitulé du compte : (.+)$/), type: 'courant', titulaire: cherche(/^Titulaire : (.+)$/), iban: cherche(/^IBAN : ([A-Z\d ]+)$/).replace(/ /g, '') || null, detail: true, du: debut.date, ancien: debut.solde, au: fin.date, nouveau: fin.solde, operations }
  verifier(compte)
  return { banque: 'Sumeria', edite: fin.date, comptes: [compte] }
}

export function interpreter(lignes: Ligne[]): Releve {
  const textes = lignes.map(texteDe), tout = textes.join('\n')
  if (/^Relevé de compte$/m.test(tout) && /^Solde confirmé du compte au/m.test(tout) && /sumeria/i.test(tout)) return interpreterSumeria(lignes, textes)
  const mutuel = /RELEVE ET INFORMATIONS BANCAIRES/.test(tout) && /creditmutuel/i.test(tout), postale = /Relevé de vos comptes/.test(tout) && /La Banque Postale/i.test(tout)
  if (!mutuel && !postale) throw new ReleveRefuse('Ce PDF n’est pas un relevé de compte du Crédit Mutuel, de La Banque Postale ou de Sumeria.')
  const banque = mutuel ? 'Crédit Mutuel' : 'La Banque Postale'
  const edite = mutuel ? dateLongue(textes[textes.findIndex((t) => /^RELEVE ET INFORMATIONS BANCAIRES/.test(t)) + 1] ?? '') : dateLongue(textes.find((t) => /Relevé édité le/.test(t)) ?? '')
  if (!edite) throw new ReleveRefuse('La date de ce relevé est introuvable.')

  const comptes: EnCours[] = [], seuls: CompteLu[] = []
  let titulaire = '', compte: EnCours | null = null, separation = 0, situation: string | null = null
  let brouillon: { date: string; montant: number; lignes: string[]; x: number; y: number; page: number } | null = null
  const poser = () => {
    if (brouillon && compte) compte.operations.push({ date: brouillon.date, montant: brouillon.montant, libelle: nettoyer(brouillon.lignes) || 'Sans libellé', ...decouper(brouillon.lignes) })
    brouillon = null
  }

  lignes.forEach((l, i) => {
    const t = textes[i], dernier = l.morceaux[l.morceaux.length - 1]
    let m: RegExpMatchArray | null
    if ((m = t.match(/^TITULAIRE\(S\) : (.+)$/))) { titulaire = m[1]; if (compte) compte.titulaire = titulaire; return }
    if (!titulaire && /^Relevé n° \d+ \| /.test(t)) titulaire = textes[i + 1] ?? ''
    if ((m = t.match(/IBAN : ([A-Z]{2}\d\d[A-Z0-9 ]+?)(?: \||$)/)) && comptes.length) { comptes[comptes.length - 1].iban ??= m[1].replace(/ /g, ''); return }

    // Les comptes dont le relevé donne seulement le solde.
    if (/^(SITUATION DE VOS|Situation de vos comptes)/.test(t)) { poser(); situation = /CREDITS/.test(t) ? null : dateLongue(t); return }
    if (situation) {
      const solde = t.match(SOLDE_FINAL), valeur = solde ? enCentimes(solde[2]) * (solde[1] === '-' ? -1 : 1) : 0
      const nu = solde ? serrer(t.slice(0, solde.index).replace(/ EUR ?$/, '')) : ''
      const [intitule, numero] = mutuel ? [nu.match(/^\d+ (.+?)(?: \([A-Z]+\))?$/)?.[1], nu.match(/^(\d{6,}) /)?.[1]] : [nu.match(/^(.+?) n° /)?.[1], nu.match(/ n° ([\dA-Z ]+)$/)?.[1]]
      if (intitule && numero) {
        seuls.push({ numero: numero.replace(/ /g, ''), intitule, ...nommer(intitule, banque), titulaire: '', iban: null, detail: false, du: null, ancien: null, au: situation, nouveau: valeur, operations: [] })
        return
      }
    }

    // L'en-tête d'un compte. Il revient en haut de chaque page.
    m = mutuel ? t.match(/^(.+?) N° (\d{6,}) en euros/) : t.match(/^(?:Vos opérations )?((?:Compte|Livret|Plan|LDD|PEL|LEP|CEL)[^:]*?) n° (\d[\dA-Z ]+?)(?: \(suite\))?$/)
    if (m) {
      poser()
      situation = null
      const numero = m[2].replace(/ /g, ''), connu = comptes.find((c) => c.numero === numero)
      if (connu) compte = connu.ferme ? null : connu
      else comptes.push((compte = { numero, intitule: m[1], ...nommer(m[1], banque), titulaire, iban: null, detail: true, du: null, ancien: null, au: '', nouveau: 0, operations: [], ferme: false }))
      return
    }
    // Les titres des colonnes donnent la limite entre débit et crédit.
    const debit = l.morceaux.find((x) => /^Débit\b/.test(x.texte)), credit = l.morceaux.find((x) => /^Crédit\b/.test(x.texte))
    if (debit && credit) { poser(); separation = (debit.fin + credit.fin) / 2; return }
    if (!compte || !separation) return
    const montant = MONTANT.test(dernier.texte) ? enCentimes(dernier.texte) * (dernier.fin > separation ? 1 : -1) : null

    if ((m = t.match(/(SOLDE (?:CREDITEUR|DEBITEUR) AU|Ancien solde au|Nouveau solde au) (\d\d\/\d\d\/\d{4})/i))) {
      poser()
      if (montant === null) throw new ReleveRefuse(`Le solde du compte ${compte.nom} est illisible.`)
      const valeur = /DEBITEUR/i.test(m[1]) ? -Math.abs(montant) : montant
      if (compte.du === null) { compte.du = dateChiffres(m[2]); compte.ancien = valeur }
      else { compte.au = dateChiffres(m[2]); compte.nouveau = valeur; compte.ferme = true; compte = null }
      return
    }
    if (compte.du === null) return
    const [premier] = l.morceaux
    if (/^\d\d\/\d\d(\/\d{4})?$/.test(premier.texte) && montant !== null) {
      poser()
      const libelle = l.morceaux.slice(1, -1).filter((x) => !/^\d\d\/\d\d\/\d{4}$/.test(x.texte))
      brouillon = { date: premier.texte, montant, lignes: [serrer(libelle.map((x) => x.texte).join(' '))], x: libelle[0]?.x ?? 0, y: l.y, page: l.page }
    } else if (brouillon && l.page === brouillon.page && Math.abs(premier.x - brouillon.x) < 6 && brouillon.y - l.y < 16) {
      brouillon.lignes.push(t)
      brouillon.y = l.y
    } else poser()
  })

  for (const c of comptes) {
    c.titulaire ||= titulaire
    if (!c.ferme || c.du === null || c.ancien === null) throw new ReleveRefuse(`Le compte ${c.nom} est incomplet : il manque une page ou un solde.`)
    // La Banque Postale n'écrit pas l'année des opérations.
    for (const o of c.operations) if (o.date.length === 5) {
      const [jour, mois] = o.date.split('/'), annee = Number(c.au.slice(0, 4))
      o.date = `${`${annee}-${mois}-${jour}` > plusJours(c.au, 10) ? annee - 1 : annee}-${mois}-${jour}`
    } else o.date = dateChiffres(o.date)
    verifier(c)
  }
  if (!comptes.some((c) => c.type === 'courant')) throw new ReleveRefuse('Aucun compte courant n’a été trouvé dans ce relevé.')
  return { banque, edite, comptes: [...comptes.map(({ ferme: _, ...c }) => c), ...seuls.filter((s) => !comptes.some((c) => c.numero === s.numero))] }
}

const JOURS_TOLERES = 5

/**
 * Vérifie qu'un relevé reprend là où s'arrête le précédent : sans jour oublié, sans opération comptée deux fois.
 * Renvoie ce qui ne va pas, ou null. « main » : des opérations ont été saisies à la main depuis, seule la date compte alors.
 */
export function suite(avant: { au: string; solde: number; main?: boolean }, c: CompteLu, nom = c.nom): string | null {
  if (c.au < avant.au) return `Ce relevé de ${nom} s’arrête le ${dateFr(c.au, true)}, avant le dernier déjà importé (${dateFr(avant.au, true)}).`
  if (!c.detail || c.du === null) return null
  // Au Crédit Mutuel, les livrets s'arrêtent parfois un jour avant le compte courant.
  if (c.du < plusJours(avant.au, -JOURS_TOLERES)) return `Ce relevé de ${nom} commence le ${dateFr(c.du, true)}, alors que le Fief a déjà tout compté jusqu’au ${dateFr(avant.au, true)}.`
  if (avant.main) return null
  if (c.du > plusJours(avant.au, JOURS_TOLERES)) return `Il manque un relevé de ${nom} : le dernier s’arrête le ${dateFr(avant.au, true)} et celui-ci commence le ${dateFr(c.du, true)}.`
  if (c.ancien !== avant.solde) return `Ce relevé de ${nom} commence avec ${euros(c.ancien ?? 0)}, mais le précédent finissait avec ${euros(avant.solde)}. Il manque peut-être un relevé entre les deux.`
  return null
}
