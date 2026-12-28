import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import Database from 'better-sqlite3'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { archives, csv } from '../src/lib/archives'
import { MIGRATIONS, ouvrir } from '../src/lib/bd'

const dossier = () => fs.mkdtempSync(path.join(os.tmpdir(), 'fief-test-'))

test('une base de la première version garde ses données', () => {
  const d = dossier(), f = path.join(d, 'fief.sqlite'), vieille = new Database(f)
  vieille.exec(MIGRATIONS[0])
  vieille.pragma('user_version = 1')
  vieille.exec(`INSERT INTO reglage VALUES ('depart', '2026-12-01');
    INSERT INTO coffre (nom, solde_initial, pourcentage) VALUES ('Donjon', 12345, 100);
    INSERT INTO categorie (nom, sens) VALUES ('Logis', 'depense'), ('Divers', 'depense');`)
  vieille.close()
  const bd = ouvrir(f)
  assert.deepEqual(bd.prepare('SELECT nom, solde_initial s, cree_le c FROM coffre').get(), { nom: 'Donjon', s: 12345, c: '2026-12-01' })
  assert.deepEqual(bd.prepare("SELECT id FROM categorie WHERE role = 'divers'").all(), [{ id: 2 }])
  assert.equal(bd.pragma('user_version', { simple: true }), MIGRATIONS.length)
  assert.equal(fs.readdirSync(path.join(d, 'sauvegardes')).length, 1, 'une copie est faite avant la transformation')
  bd.close()
})

test('un rattrapage en cours garde ses opérations quand les anciens soldes de banque sont oubliés', () => {
  const d = dossier(), f = path.join(d, 'fief.sqlite'), vieille = new Database(f)
  for (const m of MIGRATIONS.slice(0, 2)) vieille.exec(m)
  vieille.pragma('user_version = 2')
  vieille.exec(`INSERT INTO compte (nom, type) VALUES ('Banque', 'courant'); INSERT INTO bilan (debut, fin) VALUES ('2026-11-09', '2026-12-09');
    INSERT INTO releve (bilan_id, compte_id, lues, connues, reportees, solde_banque, du, au) VALUES (1, 1, 1, 0, 0, 13298, '2026-11-10', '2026-12-09');
    INSERT INTO operation (bilan_id, compte_id, date, montant, libelle, cle) VALUES (1, 1, '2026-12-01', -1250, 'X', 'x');`)
  vieille.close()
  const bd = ouvrir(f)
  assert.deepEqual(bd.prepare('SELECT lues, solde_banque s, au FROM releve').all(), [{ lues: 1, s: null, au: '2026-12-09' }])
  assert.deepEqual(bd.prepare('SELECT montant FROM operation').all(), [{ montant: -1250 }])
  bd.close()
})

test('export : archive lisible, base complète, aucun mot de passe', () => {
  const d = dossier(), bd = ouvrir(path.join(d, 'fief.sqlite'))
  bd.exec(`INSERT INTO utilisateur (nom, email, mot_de_passe) VALUES ('Test', 'secret@exemple.fr', 'EMPREINTE-SECRETE');
    INSERT INTO reglage VALUES ('depart', '2026-08-09');
    INSERT INTO compte (nom, type) VALUES ('Banque', 'courant'); INSERT INTO bilan (debut, fin) VALUES ('2026-08-09', '2026-09-09');
    INSERT INTO operation (bilan_id, compte_id, date, montant, libelle, cle) VALUES (1, 1, '2026-08-12', -1250, '=CAFÉ; "ÉTÉ"', 'x');`)
  const f = path.join(d, 'a.zip')
  fs.writeFileSync(f, archives(bd))
  bd.close()
  execFileSync('python3', ['-c', 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; z.extractall(sys.argv[2])', f, path.join(d, 'x')])
  const operations = fs.readFileSync(path.join(d, 'x', 'operations.csv'), 'utf8')
  assert.ok(operations.includes(`2026-08-12;Banque;"'=CAFÉ; ""ÉTÉ""";-12,50;`), operations)
  const copie = fs.readFileSync(path.join(d, 'x', 'fief.sqlite'))
  assert.ok(!copie.includes('EMPREINTE-SECRETE') && !copie.includes('secret@exemple.fr'))
  const relue = new Database(path.join(d, 'x', 'fief.sqlite'), { readonly: true })
  assert.deepEqual(relue.prepare('SELECT count(*) n FROM operation').get(), { n: 1 })
  relue.close()
})

test('csv vide : les titres de colonnes restent', () => {
  assert.equal(csv([], ['date', 'montant_c']).toString('utf8'), '\ufeffdate;montant\r\n')
})
