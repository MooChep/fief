// Petites fonctions partagées par le serveur et les écrans.
const entier = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const nombre = (centimes: number) => (centimes % 100 === 0 ? entier : decimal).format(centimes / 100 || 0).replace('-', '−')
export const euros = (centimes: number) => nombre(centimes) + '\u00a0€'
export const signe = (centimes: number) => (centimes > 0 ? '+' : '') + euros(centimes)

/** Lit « 1 234,56 » en centimes. Renvoie null si ce n'est pas un nombre. */
export function centimes(texte: string): number | null {
  const net = texte.replace(/[\s\u00a0\u202f€]/g, '').replace('−', '-').replace(',', '.')
  if (!/^-?\d+(\.\d{1,2})?$/.test(net)) return null
  return Math.round(parseFloat(net) * 100)
}

export const aujourdhui = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date())
export const estDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d)

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
export function dateFr(iso: string, annee = false) {
  const [a, m, j] = iso.split('-').map(Number)
  return `${j === 1 ? '1er' : j} ${MOIS[m - 1]}${annee ? ' ' + a : ''}`
}
const COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
export const dateAbregee = (iso: string) => `${Number(iso.slice(8))} ${COURTS[Number(iso.slice(5, 7)) - 1]}`
export const dateCourte = (iso: string) => `${Number(iso.slice(8))}/${iso.slice(5, 7)}`
export function plusJours(iso: string, n: number) {
  return new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10)
}
export function plusMois(iso: string, n: number) {
  const [a, m, j] = iso.split('-').map(Number)
  const dernier = new Date(Date.UTC(a, m - 1 + n + 1, 0))
  return new Date(Date.UTC(dernier.getUTCFullYear(), dernier.getUTCMonth(), Math.min(j, dernier.getUTCDate()))).toISOString().slice(0, 10)
}
/** « sept. » */
export const moisCourt = (iso: string) => COURTS[Number(iso.slice(5, 7)) - 1]
export const moisFr = (iso: string) => `${MOIS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
/** « de septembre 2026 », « d’octobre 2026 » */
export const deMois = (iso: string, majuscule = false) => { const m = moisFr(iso); return (majuscule ? 'D' : 'd') + (/^[ao]/.test(m) ? '’' : 'e ') + m }

/** Les mois dont les relevés devraient être arrivés depuis le dernier bilan : avant le 13, ou une fois le mois fini si un compte suit le mois du calendrier. */
export function moisAttendus(dernier: string, jour: string, moisEntier = false) {
  const mois: string[] = [], courant = jour.slice(0, 7), pret = !moisEntier && Number(jour.slice(8)) >= 13
  for (let m = plusMois(dernier.slice(0, 7) + '-01', 1); m.slice(0, 7) < courant || (pret && m.slice(0, 7) === courant); m = plusMois(m, 1)) mois.push(m)
  return mois
}
