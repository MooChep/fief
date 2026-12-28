import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'

// Toutes les données tiennent dans un seul fichier SQLite. Les montants sont des centimes entiers.
export const DOSSIER = path.resolve(/* turbopackIgnore: true */ process.env.FIEF_DONNEES || 'donnees')

// Chaque entrée fait passer la base à la version suivante. Ne jamais modifier une entrée déjà livrée.
export const MIGRATIONS = [
  `
  CREATE TABLE utilisateur (id INTEGER PRIMARY KEY, nom TEXT NOT NULL, email TEXT NOT NULL UNIQUE, mot_de_passe TEXT NOT NULL);
  CREATE TABLE session (jeton TEXT PRIMARY KEY, utilisateur_id INTEGER NOT NULL REFERENCES utilisateur(id) ON DELETE CASCADE, expire INTEGER NOT NULL);
  CREATE TABLE reglage (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL);

  CREATE TABLE compte (
    id INTEGER PRIMARY KEY, nom TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('courant','livret','saisi')),
    solde_initial INTEGER NOT NULL DEFAULT 0, ofx_id TEXT, archive INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE coffre (
    id INTEGER PRIMARY KEY, nom TEXT NOT NULL, objectif INTEGER NOT NULL DEFAULT 0, solde_initial INTEGER NOT NULL DEFAULT 0,
    pourcentage INTEGER NOT NULL DEFAULT 0, archive INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE categorie (
    id INTEGER PRIMARY KEY, nom TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', sens TEXT NOT NULL CHECK (sens IN ('depense','revenu')),
    role TEXT, archive INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE preteur (id INTEGER PRIMARY KEY, nom TEXT NOT NULL, montant INTEGER NOT NULL, rang INTEGER NOT NULL DEFAULT 1);

  CREATE TABLE bilan (
    id INTEGER PRIMARY KEY, debut TEXT NOT NULL, fin TEXT NOT NULL, etape INTEGER NOT NULL DEFAULT 0, scelle_le TEXT,
    recettes INTEGER, depenses INTEGER, fortune INTEGER);
  CREATE TABLE releve (
    bilan_id INTEGER NOT NULL REFERENCES bilan(id) ON DELETE CASCADE, compte_id INTEGER NOT NULL REFERENCES compte(id),
    lues INTEGER NOT NULL, connues INTEGER NOT NULL, reportees INTEGER NOT NULL, solde_banque INTEGER, PRIMARY KEY (bilan_id, compte_id));
  CREATE TABLE operation (
    id INTEGER PRIMARY KEY, bilan_id INTEGER NOT NULL REFERENCES bilan(id) ON DELETE CASCADE, compte_id INTEGER NOT NULL REFERENCES compte(id),
    date TEXT NOT NULL, montant INTEGER NOT NULL, libelle TEXT NOT NULL, fitid TEXT, cle TEXT NOT NULL,
    categorie_id INTEGER REFERENCES categorie(id), coffre_id INTEGER REFERENCES coffre(id), vers_compte_id INTEGER REFERENCES compte(id),
    verifiee INTEGER NOT NULL DEFAULT 0, UNIQUE (compte_id, cle));
  CREATE TABLE solde (
    bilan_id INTEGER NOT NULL REFERENCES bilan(id) ON DELETE CASCADE, compte_id INTEGER NOT NULL REFERENCES compte(id),
    saisi INTEGER, final INTEGER, PRIMARY KEY (bilan_id, compte_id));
  CREATE TABLE part (
    bilan_id INTEGER NOT NULL REFERENCES bilan(id) ON DELETE CASCADE, coffre_id INTEGER NOT NULL REFERENCES coffre(id),
    pourcentage INTEGER NOT NULL, montant INTEGER, PRIMARY KEY (bilan_id, coffre_id));
  CREATE TABLE total_categorie (
    bilan_id INTEGER NOT NULL REFERENCES bilan(id) ON DELETE CASCADE, categorie_id INTEGER NOT NULL REFERENCES categorie(id),
    montant INTEGER NOT NULL, PRIMARY KEY (bilan_id, categorie_id));
  CREATE TABLE versement (
    id INTEGER PRIMARY KEY, bilan_id INTEGER NOT NULL REFERENCES bilan(id) ON DELETE CASCADE, preteur_id INTEGER NOT NULL REFERENCES preteur(id),
    date TEXT NOT NULL, montant INTEGER NOT NULL);
  CREATE TABLE regle (motif TEXT PRIMARY KEY, categorie_id INTEGER REFERENCES categorie(id), coffre_id INTEGER REFERENCES coffre(id), vers_compte_id INTEGER REFERENCES compte(id));
  CREATE TABLE budget (numero INTEGER NOT NULL, categorie_id INTEGER NOT NULL REFERENCES categorie(id), montant INTEGER NOT NULL, PRIMARY KEY (numero, categorie_id));
  `,
  // Rattrapage de plusieurs périodes, saisie à la main, virements entre coffres.
  `
  ALTER TABLE coffre ADD COLUMN cree_le TEXT;
  ALTER TABLE coffre ADD COLUMN ferme_le TEXT;
  UPDATE coffre SET cree_le = (SELECT valeur FROM reglage WHERE cle = 'depart');
  UPDATE coffre SET ferme_le = COALESCE((SELECT max(fin) FROM bilan WHERE scelle_le IS NOT NULL), cree_le) WHERE archive = 1;
  ALTER TABLE operation ADD COLUMN retenue INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE releve ADD COLUMN du TEXT;
  ALTER TABLE releve ADD COLUMN au TEXT;
  CREATE TABLE mouvement (
    id INTEGER PRIMARY KEY, date TEXT NOT NULL, de_id INTEGER NOT NULL REFERENCES coffre(id), vers_id INTEGER NOT NULL REFERENCES coffre(id),
    montant INTEGER NOT NULL CHECK (montant > 0));
  UPDATE categorie SET role = 'divers', archive = 0 WHERE id = (SELECT id FROM categorie WHERE nom = 'Divers' AND role IS NULL AND sens = 'depense' LIMIT 1);
  INSERT INTO categorie (nom, description, sens, role) SELECT 'Divers', 'le reste', 'depense', 'divers'
    WHERE EXISTS (SELECT 1 FROM categorie) AND NOT EXISTS (SELECT 1 FROM categorie WHERE role = 'divers');
  `,
  // Les soldes de banque déjà lus pouvaient porter sur un autre jour que la fin du bilan : ils ne servent plus de comparaison.
  `
  UPDATE releve SET solde_banque = NULL;
  `,
  // Relevés PDF : les comptes sont reconnus par leur numéro, chaque choix est retenu, l'achat de la maison est compté à part.
  `
  ALTER TABLE compte ADD COLUMN numero TEXT;
  ALTER TABLE compte ADD COLUMN iban TEXT;
  ALTER TABLE compte ADD COLUMN titulaire TEXT NOT NULL DEFAULT '';
  ALTER TABLE compte ADD COLUMN intitule TEXT NOT NULL DEFAULT '';
  ALTER TABLE compte ADD COLUMN detaille INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE compte ADD COLUMN depart_le TEXT;
  UPDATE compte SET detaille = 1 WHERE type = 'courant';
  ALTER TABLE bilan ADD COLUMN en_chemin INTEGER;
  ALTER TABLE releve ADD COLUMN detail INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE operation ADD COLUMN tiers TEXT NOT NULL DEFAULT '';
  ALTER TABLE operation ADD COLUMN nature TEXT NOT NULL DEFAULT 'autre';
  ALTER TABLE operation ADD COLUMN paire_id INTEGER REFERENCES operation(id) ON DELETE SET NULL;
  CREATE INDEX operation_paire ON operation (paire_id);
  CREATE TABLE souvenir (
    id INTEGER PRIMARY KEY, source TEXT NOT NULL UNIQUE, cle TEXT NOT NULL, sens INTEGER NOT NULL, nature TEXT NOT NULL,
    categorie_id INTEGER REFERENCES categorie(id), coffre_id INTEGER REFERENCES coffre(id), vers_compte_id INTEGER REFERENCES compte(id));
  INSERT INTO categorie (nom, description, sens, role) SELECT 'Achat du Manoir', 'achat de la maison, compté à part', 'depense', 'maison' WHERE EXISTS (SELECT 1 FROM categorie);
  INSERT INTO reglage SELECT 'ancien_import', '1' WHERE EXISTS (SELECT 1 FROM reglage WHERE cle = 'depart');
  `,
]

export function ouvrir(fichier: string): Database.Database {
  const bd = new Database(fichier)
  bd.pragma('journal_mode = WAL')
  bd.pragma('foreign_keys = ON')
  const version = bd.pragma('user_version', { simple: true }) as number
  if (version > 0 && version < MIGRATIONS.length) {
    // Avant toute transformation, une copie de la base telle qu'elle était.
    const dossier = path.join(path.dirname(fichier), 'sauvegardes'), copie = path.join(dossier, `fief-avant-version-${MIGRATIONS.length}.sqlite`)
    fs.mkdirSync(dossier, { recursive: true })
    if (!fs.existsSync(copie)) bd.prepare('VACUUM INTO ?').run(copie)
  }
  for (let v = version; v < MIGRATIONS.length; v++) {
    bd.transaction(() => {
      bd.exec(MIGRATIONS[v])
      bd.pragma(`user_version = ${v + 1}`)
    })()
  }
  return bd
}

const global = globalThis as unknown as { fiefBd?: Database.Database }

export function bd(): Database.Database {
  if (!global.fiefBd) {
    fs.mkdirSync(DOSSIER, { recursive: true })
    global.fiefBd = ouvrir(path.join(DOSSIER, 'fief.sqlite'))
  }
  return global.fiefBd
}

export const lire = <T>(sql: string, ...p: unknown[]) => bd().prepare(sql).all(...p) as T[]
export const lireUn = <T>(sql: string, ...p: unknown[]) => bd().prepare(sql).get(...p) as T | undefined
export const ecrire = (sql: string, ...p: unknown[]) => bd().prepare(sql).run(...p)

export const reglage = (cle: string) => lireUn<{ valeur: string }>('SELECT valeur FROM reglage WHERE cle = ?', cle)?.valeur
export const regler = (cle: string, valeur: string | number) =>
  ecrire('INSERT INTO reglage VALUES (?, ?) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur', cle, String(valeur))

// Une copie par jour, les 30 dernières sont gardées.
export function sauvegarder(suffixe = '') {
  const dossier = path.join(DOSSIER, 'sauvegardes')
  fs.mkdirSync(dossier, { recursive: true })
  const cible = path.join(dossier, `fief-${new Date().toISOString().slice(0, 10)}${suffixe}.sqlite`)
  if (suffixe) fs.rmSync(cible, { force: true })
  else if (fs.existsSync(cible)) return
  bd().prepare('VACUUM INTO ?').run(cible)
  const copies = fs.readdirSync(dossier).filter((f) => /^fief-\d.*\.sqlite$/.test(f)).sort()
  for (const f of copies.slice(0, -30)) fs.rmSync(path.join(dossier, f), { force: true })
}
