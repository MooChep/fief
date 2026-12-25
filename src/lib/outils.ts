// Petites fonctions partagées par le serveur et les écrans.
const entier = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const nombre = (centimes: number) => (centimes % 100 === 0 ? entier : decimal).format(centimes / 100).replace('-', '−')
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
export const dateCourte = (iso: string) => `${Number(iso.slice(8))}/${iso.slice(5, 7)}`
export const periode = (debut: string, fin: string) => `du ${dateFr(debut, debut.slice(0, 4) !== fin.slice(0, 4))} au ${dateFr(fin, true)}`
export function plusMois(iso: string, n: number) {
  const [a, m, j] = iso.split('-').map(Number)
  const dernier = new Date(Date.UTC(a, m - 1 + n + 1, 0))
  return new Date(Date.UTC(dernier.getUTCFullYear(), dernier.getUTCMonth(), Math.min(j, dernier.getUTCDate()))).toISOString().slice(0, 10)
}
export const moisFr = (iso: string) => `${MOIS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
