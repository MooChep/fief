import 'server-only'
import { ecrire, lire, lireUn, regler } from './bd'
import { achatMaison, categorieProbable, cleTiers, compteDesigne, compteVise, paires, rappeler, ressemble, sansAccent, type Candidat, type CompteSuivi, type Souvenir } from './classement'
import { bilansOuverts, categories, coffres, dernierJour, dernierScelle, serments } from './etat'
import { deMois, moisFr } from './outils'
import { lirePdf } from './pdf'
import { Refus, refuser } from './refus'
import { interpreter, type CompteLu, type Releve, ReleveRefuse, suite } from './releves'

const TAILLE_MAX = 8e6, FICHIERS_MAX = 60
export type Lecture = { releves: { fichier: string; releve: Releve }[]; erreurs: string[] }

/** Lit les PDF déposés, du plus ancien au plus récent. Rien n'est écrit sur le disque. */
export async function lireFichiers(f: FormData): Promise<Lecture> {
  const fichiers = f.getAll('fichiers').filter((x): x is File => x instanceof File && x.size > 0), lecture: Lecture = { releves: [], erreurs: [] }
  if (!fichiers.length) return { releves: [], erreurs: ['Choisissez au moins un relevé.'] }
  if (fichiers.length > FICHIERS_MAX) return { releves: [], erreurs: [`Déposez ${FICHIERS_MAX} relevés au plus à la fois.`] }
  for (const fichier of fichiers) {
    const nom = fichier.name.slice(0, 80)
    try {
      if (fichier.size > TAILLE_MAX) throw new ReleveRefuse('Ce fichier est trop gros pour un relevé.')
      const octets = new Uint8Array(await fichier.arrayBuffer())
      if (!Buffer.from(octets.subarray(0, 1024)).includes('%PDF-')) throw new ReleveRefuse('Ce fichier n’est pas un PDF.')
      lecture.releves.push({ fichier: nom, releve: interpreter(await lirePdf(octets)) })
    } catch (e) {
      if (!(e instanceof ReleveRefuse)) console.error('Relevé illisible', e instanceof Error ? e.name : '')
      lecture.erreurs.push(`${nom} : ${e instanceof ReleveRefuse ? e.message : 'ce PDF est illisible ou protégé par un mot de passe.'}`)
    }
  }
  lecture.releves.sort((a, b) => a.releve.edite.localeCompare(b.releve.edite))
  return lecture
}

const finDe = (r: Releve) => r.comptes.find((c) => c.type === 'courant')!.au

export function ouvrirBilan(debut: string, fin: string): number {
  const { lastInsertRowid: id } = ecrire('INSERT INTO bilan (debut, fin) VALUES (?, ?)', debut, fin)
  for (const c of coffres()) ecrire('INSERT INTO part (bilan_id, coffre_id, pourcentage) VALUES (?, ?, ?)', id, c.id, c.pourcentage)
  return Number(id)
}

/** Chaque bilan finit avec le plus tardif de ses relevés et commence où finit le précédent. */
function recaler() {
  let debut = dernierJour()
  for (const b of bilansOuverts()) {
    const fin = lireUn<{ f: string | null }>("SELECT max(r.au) f FROM releve r JOIN compte c ON c.id = r.compte_id WHERE r.bilan_id = ? AND c.type = 'courant'", b.id)!.f ?? b.fin
    ecrire('UPDATE bilan SET debut = ?, fin = ?, etape = 0 WHERE id = ?', debut, fin, b.id)
    debut = fin
  }
  regler('etape_rattrapage', 0)
}

export function creerCompte(c: CompteLu, nom: string, solde: number): number {
  return Number(ecrire('INSERT INTO compte (nom, type, solde_initial, numero, iban, titulaire, intitule, detaille, depart_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    nom, c.type, solde, c.numero, c.iban, c.titulaire, c.intitule, c.detail ? 1 : 0, c.du ?? c.au).lastInsertRowid)
}

type CompteConnu = { id: number; nom: string; solde_initial: number; depart_le: string }

/** Ce que l'on sait déjà d'un compte : la date et le solde de son dernier relevé, et s'il a été saisi à la main depuis. */
function dernierEtat(c: CompteConnu) {
  const r = lireUn<{ au: string; solde: number; b: number }>('SELECT au, solde_banque solde, bilan_id b FROM releve WHERE compte_id = ? AND solde_banque IS NOT NULL ORDER BY au DESC LIMIT 1', c.id)
  const main = lireUn('SELECT 1 FROM releve WHERE compte_id = ? AND solde_banque IS NULL AND bilan_id > ?', c.id, r?.b ?? 0) !== undefined
  return { au: r?.au ?? c.depart_le, solde: r?.solde ?? c.solde_initial, main }
}

/** Ajoute un relevé au bilan de son mois. Renvoie null s'il était déjà là, sinon le nombre d'opérations ajoutées. */
function ajouterReleve(r: Releve): number | null {
  const connus = new Map(r.comptes.map((c) => [c.numero, lireUn<CompteConnu>('SELECT id, nom, solde_initial, depart_le FROM compte WHERE numero = ? AND archive = 0', c.numero)]))
  const fin = finDe(r), mois = fin.slice(0, 7), courant = connus.get(r.comptes.find((c) => c.type === 'courant')!.numero)
  if (courant && lireUn('SELECT 1 FROM releve WHERE compte_id = ? AND au = ?', courant.id, fin)) return null
  for (const c of r.comptes) {
    const connu = connus.get(c.numero)
    if (!connu) continue
    const probleme = suite(dernierEtat(connu), c, connu.nom)
    if (probleme) refuser(probleme)
  }
  const scelle = dernierScelle()
  if (scelle && mois <= scelle.fin.slice(0, 7)) refuser(`Le bilan ${deMois(scelle.fin)} est déjà scellé. Rouvrez-le pour y ajouter un relevé.`)
  const ouverts = bilansOuverts(), bilan = ouverts.find((b) => b.fin.slice(0, 7) === mois)?.id ?? (ouverts.some((b) => b.fin > fin) ? refuser(`Un bilan plus récent que ${moisFr(fin)} est déjà ouvert. Abandonnez-le, puis déposez tous les relevés ensemble.`) : ouvrirBilan(ouverts.at(-1)?.fin ?? dernierJour(), fin))

  let ajoutees = 0
  for (const c of r.comptes) {
    const connu = connus.get(c.numero), id = connu?.id ?? creerCompte(c, c.nom, 0)
    // Un compte découvert en cours de route : l'argent qu'il contenait déjà arrive dans le Fief.
    if (!connu && c.ancien) ecrire("INSERT INTO operation (bilan_id, compte_id, date, montant, libelle, tiers, cle, categorie_id) VALUES (?, ?, ?, ?, ?, '', ?, (SELECT id FROM categorie WHERE role = 'recolte'))", bilan, id, c.du, c.ancien, `Solde trouvé à l’ouverture de ${c.nom}`, `ecart|${c.numero}`)
    ecrire("UPDATE compte SET iban = COALESCE(?, iban), titulaire = CASE WHEN ? = '' THEN titulaire ELSE ? END, detaille = max(detaille, ?) WHERE id = ?", c.iban, c.titulaire, c.titulaire, c.detail ? 1 : 0, id)
    ecrire('INSERT INTO releve (bilan_id, compte_id, lues, connues, reportees, solde_banque, du, au, detail) VALUES (?, ?, ?, 0, 0, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET lues = excluded.lues, solde_banque = excluded.solde_banque, du = excluded.du, au = excluded.au, detail = excluded.detail',
      bilan, id, c.operations.length, c.nouveau, c.du, c.au, c.detail ? 1 : 0)
    const vues = new Map<string, number>()
    for (const o of c.operations) {
      const base = `${c.au}|${o.date}|${o.montant}|${o.libelle}`, n = vues.get(base) ?? 0
      vues.set(base, n + 1)
      // Une opération déjà recopiée à la main est reconnue, pas ajoutée une seconde fois.
      const recopiee = lireUn<{ id: number }>("SELECT id FROM operation WHERE compte_id = ? AND bilan_id = ? AND date = ? AND montant = ? AND cle LIKE 'main|%' ORDER BY id", id, bilan, o.date, o.montant)
      if (recopiee) ecrire('UPDATE operation SET cle = ?, libelle = ?, tiers = ?, nature = ? WHERE id = ?', `${base}|${n}`, o.libelle, o.tiers, o.nature, recopiee.id)
      else {
        // « retenue = -1 » : pas encore classée.
        ecrire('INSERT INTO operation (bilan_id, compte_id, date, montant, libelle, tiers, nature, cle, retenue) VALUES (?, ?, ?, ?, ?, ?, ?, ?, -1)', bilan, id, o.date, o.montant, o.libelle, o.tiers, o.nature, `${base}|${n}`)
        ajoutees++
      }
    }
  }
  return ajoutees
}

/** Importe les relevés lus, du plus ancien au plus récent, puis classe toutes les nouvelles opérations. */
export function importer(lecture: Lecture, essayer: <T>(f: () => T) => T): { ajoutes: number; operations: number; connus: number; erreurs: string[] } {
  const bilan = { ajoutes: 0, operations: 0, connus: 0, erreurs: [...lecture.erreurs] }
  for (const { fichier, releve } of lecture.releves) {
    try {
      const n = essayer(() => ajouterReleve(releve))
      if (n === null) bilan.connus++
      else { bilan.ajoutes++; bilan.operations += n }
    } catch (e) {
      if (!(e instanceof Refus)) throw e
      bilan.erreurs.push(`${fichier} : ${e.message}`)
    }
  }
  if (bilan.ajoutes) { recaler(); classerNouvelles() }
  return bilan
}

// ── Classement ─────────────────────────────────────────────────────────────

type Nouvelle = Candidat & { tiers: string; cle: string; numero: string | null; tierce: string }
type Cible = { categorie: number | null; coffre: number | null; compte: number | null }

export const relierOperations = (a: number, compteA: number, b: number, compteB: number, verifiee: boolean) => {
  for (const [id, autre, compte] of [[a, b, compteB], [b, a, compteA]]) ecrire('UPDATE operation SET categorie_id = NULL, coffre_id = NULL, vers_compte_id = ?, paire_id = ?, verifiee = ?, retenue = 0 WHERE id = ?', compte, autre, verifiee ? 1 : 0, id)
}

/** À partir de 500 €, une dépense reconnue par un simple mot est montrée : un coffre l'a peut-être payée. */
const GROSSE_DEPENSE = 50000

function classerNouvelles() {
  const cats = categories(), role = (r: string) => cats.find((c) => c.role === r)!.id
  const recolte = role('recolte'), divers = role('divers'), maison = role('maison'), sermentsId = role('serments')
  const poser = (id: number, c: Partial<Cible>, verifiee: boolean, retenue = false) =>
    ecrire('UPDATE operation SET categorie_id = ?, coffre_id = ?, vers_compte_id = ?, verifiee = ?, retenue = ? WHERE id = ?', c.categorie ?? null, c.coffre ?? null, c.compte ?? null, verifiee ? 1 : 0, retenue ? 1 : 0, id)
  const nouvelles = () => lire<Omit<Nouvelle, 'tierce'>>("SELECT o.id, o.compte_id compteId, o.date, o.montant, o.libelle, o.tiers, o.nature, o.cle, c.numero FROM operation o JOIN compte c ON c.id = o.compte_id WHERE o.retenue = -1 ORDER BY o.date, o.id").map((o): Nouvelle => ({ ...o, tierce: cleTiers(o.tiers, o.nature) }))

  // 1. Les virements entre vos comptes, y compris quand l'autre moitié était arrivée avec un relevé précédent.
  const suivis = lire<CompteSuivi>('SELECT id, iban, titulaire, intitule, type, (SELECT max(au) FROM releve WHERE compte_id = compte.id) jusque FROM compte WHERE detaille = 1 AND archive = 0')
  const colonnes = 'SELECT o.id, o.compte_id compteId, o.date, o.montant, o.libelle, o.nature FROM operation o'
  const seules = lire<Candidat>(`${colonnes} JOIN compte v ON v.id = o.vers_compte_id WHERE o.paire_id IS NULL AND v.detaille = 1 AND o.retenue <> -1`)
  // Déjà rangées comme une dépense ou un revenu, avant que l'autre compte soit suivi.
  const rangees = lire<Candidat>(`${colonnes} JOIN bilan b ON b.id = o.bilan_id WHERE b.scelle_le IS NULL AND o.paire_id IS NULL AND o.categorie_id IS NOT NULL AND o.nature = 'virement' AND o.retenue <> -1`)
  const neuves = new Set(nouvelles().map((o) => o.id)), relie = (a: Candidat, b: Candidat) => {
    if (neuves.has(a.id) === neuves.has(b.id)) return
    const [ancienne, neuve] = neuves.has(a.id) ? [b, a] : [a, b]
    if (rangees.includes(ancienne)) return relierOperations(a.id, a.compteId, b.id, b.compteId, true)
    // La moitié déjà connue, peut-être scellée, garde son classement.
    if (lireUn('SELECT 1 FROM operation WHERE id = ? AND vers_compte_id = ?', ancienne.id, neuve.compteId) === undefined) return
    ecrire('UPDATE operation SET paire_id = ? WHERE id = ?', neuve.id, ancienne.id)
    poser(neuve.id, { compte: ancienne.compteId }, true)
    ecrire('UPDATE operation SET paire_id = ? WHERE id = ?', ancienne.id, neuve.id)
  }
  for (const { a, b, sur } of paires([...nouvelles(), ...seules, ...rangees], suivis)) {
    if (neuves.has(a.id) && neuves.has(b.id)) { if (sur) relierOperations(a.id, a.compteId, b.id, b.compteId, true) }
    else if (sur || ![a, b].some((o) => rangees.includes(o))) relie(a, b)
  }

  // 2. La même opération a déjà été classée, avant un bilan abandonné ou un nouveau départ.
  const exacts = new Map(lire<{ source: string; categorie: number | null; coffre: number | null; compte: number | null }>(`
    SELECT s.source, s.categorie_id categorie, s.coffre_id coffre, s.vers_compte_id compte FROM souvenir s LEFT JOIN categorie c ON c.id = s.categorie_id LEFT JOIN coffre f ON f.id = s.coffre_id LEFT JOIN compte v ON v.id = s.vers_compte_id
    WHERE COALESCE(c.archive, f.archive, v.archive, 0) = 0`).map((s) => [s.source, s]))
  for (const o of nouvelles()) {
    const s = exacts.get(`${o.numero}|${o.cle}`)
    if (s && s.compte === null) poser(o.id, s, true, true)
  }

  // Une paire que rien ne nomme est seulement proposée, après vos propres choix.
  for (const { a, b } of paires(nouvelles(), suivis)) relierOperations(a.id, a.compteId, b.id, b.compteId, false)

  // 3. Le reste, une opération à la fois.
  const sansDetail = lire<{ id: number; nom: string; type: string }>('SELECT id, nom, type FROM compte WHERE detaille = 0 AND archive = 0')
  const souvenirs = lire<Souvenir & { categorie: number | null; compte: number | null }>(`
    SELECT s.cle, s.sens, s.nature, s.categorie_id categorie, s.vers_compte_id compte, '' cible FROM souvenir s LEFT JOIN categorie c ON c.id = s.categorie_id LEFT JOIN compte v ON v.id = s.vers_compte_id
    WHERE s.coffre_id IS NULL AND s.cle <> '' AND COALESCE(c.archive, v.archive, 0) = 0 ORDER BY s.id DESC`).map((s) => ({ ...s, cible: s.compte !== null ? `cpt:${s.compte}` : `cat:${s.categorie}` }))
  // Les choix faits avec les anciens fichiers OFX, où la ville et le commerçant étaient mélangés.
  const anciennes = lire<{ motif: string; categorie: number }>('SELECT r.motif, r.categorie_id categorie FROM regle r JOIN categorie c ON c.id = r.categorie_id WHERE c.archive = 0')
  const { mensualite, du } = serments()
  for (const o of nouvelles()) {
    const designe = compteDesigne(o, suivis), compte = designe?.compte ?? compteVise(o, sansDetail.filter((c) => c.id !== o.compteId))
    if (compte !== null) { poser(o.id, { compte }, designe?.sur ?? true); continue }
    const s = rappeler({ cle: o.tierce, montant: o.montant, nature: o.nature }, souvenirs)
    if (s) {
      const [genre, id] = s.cible.split(':'), cible = Number(id)
      // L'achat de la maison n'arrive qu'une fois : on ne le déduit jamais sans le montrer.
      if (cible !== o.compteId || genre === 'cat') { poser(o.id, genre === 'cat' ? { categorie: cible } : { compte: cible }, s.sur && !(genre === 'cat' && cible === maison), true); continue }
    }
    const ancienne = o.nature === 'carte' && o.tierce.length >= 5 ? anciennes.find((r) => r.motif.startsWith(o.montant > 0 ? '+' : '-') && ` ${r.motif.slice(2)} `.includes(` ${o.tierce} `)) : undefined
    if (ancienne) { poser(o.id, { categorie: ancienne.categorie }, true, true); continue }
    if (achatMaison(o)) { poser(o.id, { categorie: maison }, false); continue }
    if (du > 0 && mensualite > 0 && o.montant === -mensualite && o.nature === 'virement') { poser(o.id, { categorie: sermentsId }, false); continue }
    // Un remboursement sur la carte vient en moins de la dépense, ce n'est pas un revenu.
    const rembourse = o.nature === 'carte' && o.montant > 0, nom = categorieProbable(o.nature === 'carte' ? o.tiers : o.libelle, rembourse ? -o.montant : o.montant), probable = nom && cats.find((c) => sansAccent(c.nom) === sansAccent(nom))
    poser(o.id, { categorie: probable ? probable.id : o.montant > 0 && !rembourse ? recolte : divers }, !!probable && o.montant > -GROSSE_DEPENSE)
  }

  // Un second versement du même prêteur, sans le mot « prêt » : même personne et même montant.
  const libres = lire<{ id: number; tiers: string; montant: number; categorie: number }>("SELECT id, tiers, montant, categorie_id categorie FROM operation WHERE verifiee = 0 AND montant > 0 AND nature = 'virement' AND categorie_id IS NOT NULL AND bilan_id IN (SELECT id FROM bilan WHERE scelle_le IS NULL)")
  const prets = libres.filter((o) => o.categorie === maison)
  for (const o of libres) if (o.categorie === recolte && prets.some((p) => p.montant === o.montant && ressemble(cleTiers(p.tiers, 'virement'), cleTiers(o.tiers, 'virement'), 'virement'))) poser(o.id, { categorie: maison }, false)
}

/** Retient un choix fait par une personne. Reclasser la même opération remplace l'ancien choix. */
export function retenir(id: number) {
  ecrire('DELETE FROM souvenir WHERE source = (SELECT c.numero || \'|\' || o.cle FROM operation o JOIN compte c ON c.id = o.compte_id WHERE o.id = ?)', id)
  const o = lireUn<{ source: string | null; tiers: string; libelle: string; nature: Nouvelle['nature']; montant: number; categorie: number | null; coffre: number | null; compte: number | null }>(`
    SELECT c.numero || '|' || o.cle source, o.tiers, o.libelle, o.nature, o.montant, o.categorie_id categorie, o.coffre_id coffre, o.vers_compte_id compte
    FROM operation o JOIN compte c ON c.id = o.compte_id WHERE o.id = ? AND o.cle NOT LIKE 'main|%' AND o.cle NOT LIKE 'ecart|%'`, id)
  if (o?.source) ecrire('INSERT INTO souvenir (source, cle, sens, nature, categorie_id, coffre_id, vers_compte_id) VALUES (?, ?, ?, ?, ?, ?, ?)', o.source, cleTiers(o.tiers, o.nature), Math.sign(o.montant), o.nature, o.categorie, o.coffre, o.compte)
}

export const resume = (r: ReturnType<typeof importer>) => {
  const s = (n: number) => (n > 1 ? 's' : '')
  return [r.ajoutes ? `${r.ajoutes} relevé${s(r.ajoutes)} lu${s(r.ajoutes)}, ${r.operations ? `${r.operations} opération${s(r.operations)} ajoutée${s(r.operations)}` : 'aucune opération'}.` : '', r.connus ? `${r.connus} relevé${s(r.connus)} déjà importé${s(r.connus)}, sans rien doubler.` : ''].filter(Boolean).join(' ')
}
