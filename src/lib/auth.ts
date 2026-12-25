import 'server-only'
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { bd, DOSSIER, ecrire, lireUn } from './bd'

const COOKIE = 'fief_session'
const DUREE = 60 * 24 * 3600
export const MAX_COMPTES = 2

const empreinte = (jeton: string) => createHash('sha256').update(jeton).digest('hex')

export function chiffrer(motDePasse: string) {
  const sel = randomBytes(16)
  return sel.toString('hex') + ':' + scryptSync(motDePasse, sel, 64).toString('hex')
}
function correspond(motDePasse: string, stocke: string) {
  const [sel, attendu] = stocke.split(':').map((h) => Buffer.from(h, 'hex'))
  return timingSafeEqual(scryptSync(motDePasse, sel, 64), attendu)
}

/** Code demandé pour créer un accès : fourni par CODE_INVITATION, sinon généré dans le dossier de données. */
export function codeInvitation() {
  if (process.env.CODE_INVITATION) return process.env.CODE_INVITATION
  bd()
  const fichier = path.join(DOSSIER, 'code-invitation.txt')
  if (!fs.existsSync(fichier)) fs.writeFileSync(fichier, randomBytes(4).toString('hex'), { mode: 0o600 })
  return fs.readFileSync(fichier, 'utf8').trim()
}

export const nombreComptes = () => lireUn<{ n: number }>('SELECT count(*) n FROM utilisateur')!.n

// Cinq essais ratés bloquent l'adresse e-mail, ou le code d'invitation, pendant quinze minutes.
const essais = new Map<string, { n: number; fin: number }>()
export const bloque = (cle: string) => {
  const e = essais.get(cle)
  if (e && e.fin < Date.now()) essais.delete(cle)
  return (essais.get(cle)?.n ?? 0) >= 5
}
export const rater = (cle: string) => {
  if (essais.size > 1000) essais.clear()
  essais.set(cle, { n: (essais.get(cle)?.n ?? 0) + 1, fin: Date.now() + 15 * 60_000 })
}
export const reussir = (cle: string) => essais.delete(cle)

const FACTICE = chiffrer('aucun')
export function verifier(email: string, motDePasse: string): number | null {
  const u = lireUn<{ id: number; mot_de_passe: string }>('SELECT id, mot_de_passe FROM utilisateur WHERE email = ?', email)
  const ok = correspond(motDePasse, u?.mot_de_passe ?? FACTICE)
  return u && ok ? u.id : null
}

export async function ouvrirSession(utilisateurId: number) {
  const jeton = randomBytes(32).toString('hex')
  ecrire('DELETE FROM session WHERE expire < ?', Date.now())
  ecrire('INSERT INTO session VALUES (?, ?, ?)', empreinte(jeton), utilisateurId, Date.now() + DUREE * 1000)
  const https = (await headers()).get('x-forwarded-proto')?.split(',')[0] === 'https'
  ;(await cookies()).set(COOKIE, jeton, { httpOnly: true, sameSite: 'lax', secure: https, path: '/', maxAge: DUREE })
}

export async function fermerSession() {
  const c = await cookies()
  const jeton = c.get(COOKIE)?.value
  if (jeton) ecrire('DELETE FROM session WHERE jeton = ?', empreinte(jeton))
  c.delete(COOKIE)
}

export async function utilisateur() {
  const jeton = (await cookies()).get(COOKIE)?.value
  if (!jeton) return null
  return lireUn<{ id: number; nom: string }>('SELECT u.id, u.nom FROM session s JOIN utilisateur u ON u.id = s.utilisateur_id WHERE s.jeton = ? AND s.expire > ?', empreinte(jeton), Date.now()) ?? null
}

/** À appeler en tête de chaque page et de chaque action : renvoie vers la connexion si besoin. */
export async function exiger() {
  const u = await utilisateur()
  if (!u) redirect('/connexion')
  return u
}
