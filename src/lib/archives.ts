// Export de toutes les données : des tableaux CSV lisibles partout et une copie de la base pour tout restaurer.
import Database from 'better-sqlite3'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'

type Fichier = { nom: string; contenu: Buffer }

/** Une archive ZIP simple, sans dépendance. */
export function zip(fichiers: Fichier[], quand = new Date()): Buffer {
  const heure = (quand.getHours() << 11) | (quand.getMinutes() << 5) | (quand.getSeconds() >> 1)
  const jour = ((quand.getFullYear() - 1980) << 9) | ((quand.getMonth() + 1) << 5) | quand.getDate()
  const corps: Buffer[] = [], sommaire: Buffer[] = []
  let position = 0
  for (const f of fichiers) {
    const nom = Buffer.from(f.nom, 'utf8'), serre = deflateRawSync(f.contenu)
    const commun = Buffer.alloc(26)
    commun.writeUInt16LE(20, 0)
    commun.writeUInt16LE(0x0800, 2) // noms en UTF-8
    commun.writeUInt16LE(8, 4)
    commun.writeUInt16LE(heure, 6)
    commun.writeUInt16LE(jour, 8)
    commun.writeUInt32LE(crc32(f.contenu), 10)
    commun.writeUInt32LE(serre.length, 14)
    commun.writeUInt32LE(f.contenu.length, 18)
    commun.writeUInt16LE(nom.length, 22)
    corps.push(Buffer.from('PK\x03\x04', 'latin1'), commun, nom, serre)
    const suite = Buffer.alloc(14)
    suite.writeUInt32LE(position, 10)
    sommaire.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), commun, suite, nom)
    position += 30 + nom.length + serre.length
  }
  const table = Buffer.concat(sommaire), fin = Buffer.alloc(22)
  fin.write('PK\x05\x06', 0, 'latin1')
  fin.writeUInt16LE(fichiers.length, 8)
  fin.writeUInt16LE(fichiers.length, 10)
  fin.writeUInt32LE(table.length, 12)
  fin.writeUInt32LE(position, 16)
  return Buffer.concat([...corps, table, fin])
}

const cellule = (v: unknown) => {
  if (v === null || v === undefined) return ''
  let s = String(v)
  // Un tableur exécuterait un texte commençant par « = » : l'apostrophe l'en empêche.
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** CSV pour Excel en français : point-virgule, virgule décimale et accents reconnus. Les colonnes en centimes finissent par « _c ». */
export function csv(lignes: Record<string, unknown>[], colonnes: string[]): Buffer {
  const texte = [colonnes.map((c) => c.replace(/_c$/, '')).join(';')]
  for (const l of lignes) texte.push(colonnes.map((c) => (c.endsWith('_c') && typeof l[c] === 'number' ? ((l[c] as number) / 100).toFixed(2).replace('.', ',') : cellule(l[c]))).join(';'))
  return Buffer.from('\ufeff' + texte.join('\r\n') + '\r\n', 'utf8')
}

const TABLEAUX: [string, string][] = [
  ['operations.csv', `SELECT o.date, c.nom compte, o.libelle, o.montant montant_c, COALESCE(k.nom, '') categorie, COALESCE(f.nom, '') coffre, COALESCE(v.nom, '') virement_avec, b.fin bilan_du, CASE WHEN b.scelle_le IS NULL THEN 'en cours' ELSE 'scellé' END etat
    FROM operation o JOIN compte c ON c.id = o.compte_id JOIN bilan b ON b.id = o.bilan_id LEFT JOIN categorie k ON k.id = o.categorie_id LEFT JOIN coffre f ON f.id = o.coffre_id LEFT JOIN compte v ON v.id = o.vers_compte_id ORDER BY o.date, o.id`],
  ['soldes.csv', `SELECT date, compte, genre, solde_c FROM (
      SELECT (SELECT valeur FROM reglage WHERE cle = 'depart') date, nom compte, type genre, solde_initial solde_c, id FROM compte
      UNION ALL SELECT b.fin, c.nom, c.type, s.final, c.id FROM solde s JOIN bilan b ON b.id = s.bilan_id JOIN compte c ON c.id = s.compte_id WHERE s.final IS NOT NULL) ORDER BY date, id`],
  ['bilans.csv', 'SELECT debut dernier_jour_precedent, fin, recettes recoltes_c, depenses tributs_c, recettes - depenses butin_c, fortune tresor_c, scelle_le FROM bilan ORDER BY fin'],
  ['coffres.csv', `SELECT nom coffre, objectif objectif_c, solde_initial depart_c, cree_le, ferme_le supprime_le FROM coffre ORDER BY id`],
  ['coffres-mouvements.csv', `SELECT date, coffre, montant_c, origine, pourcentage FROM (
      SELECT b.fin date, c.nom coffre, p.montant montant_c, 'partage du bilan' origine, p.pourcentage FROM part p JOIN bilan b ON b.id = p.bilan_id JOIN coffre c ON c.id = p.coffre_id WHERE p.montant IS NOT NULL
      UNION ALL SELECT o.date, c.nom, o.montant, 'opération : ' || o.libelle, NULL FROM operation o JOIN bilan b ON b.id = o.bilan_id JOIN coffre c ON c.id = o.coffre_id WHERE b.scelle_le IS NOT NULL
      UNION ALL SELECT m.date, d.nom, -m.montant, 'virement vers ' || v.nom, NULL FROM mouvement m JOIN coffre d ON d.id = m.de_id JOIN coffre v ON v.id = m.vers_id
      UNION ALL SELECT m.date, v.nom, m.montant, 'virement depuis ' || d.nom, NULL FROM mouvement m JOIN coffre d ON d.id = m.de_id JOIN coffre v ON v.id = m.vers_id) ORDER BY date`],
  ['budgets.csv', 'SELECT b.numero periode, c.nom categorie, b.montant prevu_c FROM budget b JOIN categorie c ON c.id = b.categorie_id ORDER BY b.numero, c.id'],
  ['depenses-par-categorie.csv', 'SELECT b.fin bilan_du, c.nom categorie, c.sens, t.montant reel_c FROM total_categorie t JOIN bilan b ON b.id = t.bilan_id JOIN categorie c ON c.id = t.categorie_id ORDER BY b.fin, c.id'],
  ['pret.csv', `SELECT p.nom preteur, p.rang tour, p.montant prete_c, COALESCE(sum(v.montant), 0) rembourse_c, p.montant - COALESCE(sum(v.montant), 0) reste_c FROM preteur p LEFT JOIN versement v ON v.preteur_id = p.id GROUP BY p.id ORDER BY p.rang, p.id`],
  ['pret-versements.csv', 'SELECT v.date, p.nom preteur, v.montant montant_c FROM versement v JOIN preteur p ON p.id = v.preteur_id ORDER BY v.date, v.id'],
]

const LISEZ_MOI = `Les archives du Fief

Les fichiers .csv s'ouvrent dans Excel, LibreOffice ou Google Sheets.
Les montants sont en euros.

Le fichier fief.sqlite est la copie complète des données, sans vos accès ni vos mots de passe.
Pour tout remettre en place sur un ordinateur où Le Fief est installé :
1. Arrêtez Le Fief.
2. Dans son dossier « donnees », mettez de côté les fichiers fief.sqlite, fief.sqlite-wal et fief.sqlite-shm s'ils existent.
3. Copiez-y le fichier fief.sqlite de cette archive.
4. Relancez Le Fief et recréez vos deux accès avec le code d'invitation.

Cette archive contient toutes vos finances : gardez-la dans un endroit sûr.
`

export function archives(bd: Database.Database): Buffer {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'fief-'))
  try {
    const chemin = path.join(dossier, 'fief.sqlite')
    bd.prepare('VACUUM INTO ?').run(chemin)
    const copie = new Database(chemin)
    let tableaux: Fichier[]
    try {
      // VACUUM réécrit le fichier : les accès effacés ne restent pas dans la copie.
      copie.exec('DELETE FROM session; DELETE FROM utilisateur; VACUUM;')
      tableaux = TABLEAUX.map(([nom, sql]) => {
        const requete = copie.prepare(sql)
        return { nom, contenu: csv(requete.all() as Record<string, unknown>[], requete.columns().map((c) => c.name)) }
      })
    } finally {
      copie.close()
    }
    return zip([{ nom: 'LISEZ-MOI.txt', contenu: Buffer.from('\ufeff' + LISEZ_MOI.replace(/\n/g, '\r\n')) }, ...tableaux, { nom: 'fief.sqlite', contenu: fs.readFileSync(chemin) }])
  } finally {
    fs.rmSync(dossier, { recursive: true, force: true })
  }
}
