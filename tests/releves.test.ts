import assert from 'node:assert/strict'
import { test } from 'node:test'
import { achatMaison, cleTiers, compteDesigne, compteVise, paires, rappeler, type CompteSuivi } from '../src/lib/classement'
import { lirePdf } from '../src/lib/pdf'
import { decouper, interpreter, suite } from '../src/lib/releves'
import { type Faux, fauxPdf, JEU } from './faux'

const lire = async (f: Faux) => interpreter(await lirePdf(fauxPdf(f)))

test('relevé du Crédit Mutuel : comptes, dates, soldes et opérations', async () => {
  const r = await lire(JEU['cm-septembre.pdf']), [courant, livret] = r.comptes
  assert.deepEqual([r.banque, r.edite, r.comptes.length], ['Crédit Mutuel', '2026-09-10', 2])
  assert.deepEqual([courant.nom, courant.type, courant.titulaire, courant.du, courant.ancien, courant.au], ['Crédit Mutuel', 'courant', 'M DUPONT ALEX', '2026-08-10', 160000, '2026-09-10'])
  assert.equal(courant.operations.length, 9)
  assert.deepEqual(courant.operations[0], { date: '2026-08-14', montant: -5240, libelle: 'PAIEMENT CB 1308 NANTES E.LECLERC', tiers: 'E.LECLERC', nature: 'carte' })
  assert.deepEqual([livret.nom, livret.type, livret.nouveau], ['Livret Bleu, Crédit Mutuel', 'livret', 850000])
})

test('relevé de La Banque Postale : plusieurs pages, année retrouvée, livret sans détail', async () => {
  const r = await lire(JEU['lbp-septembre']), [courant, livret, jeune] = r.comptes
  assert.equal(r.comptes.length, 3)
  assert.equal(courant.operations.length, 33)
  assert.deepEqual([courant.operations[0].date, courant.operations[0].tiers, courant.operations[0].nature], ['2026-08-10', 'FAUX MARCHE', 'carte'])
  assert.equal(courant.nouveau, 299565)
  assert.deepEqual([livret.detail, livret.operations.length], [true, 0])
  assert.deepEqual([jeune.nom, jeune.detail, jeune.nouveau, jeune.ancien], ['Livret Jeune, La Banque Postale', false, 160000, null])
})

test('un relevé dont les totaux ne tombent pas juste est refusé, un autre PDF aussi', async () => {
  const f = JEU['cm-septembre.pdf'], [c, ...reste] = f.comptes
  await assert.rejects(lire({ ...f, comptes: [{ ...c, nouveau: 1 }, ...reste] }), /ne donnent pas le nouveau solde/)
  await assert.rejects(async () => interpreter([]), /n’est pas un relevé/)
})

test('année des opérations de décembre dans un relevé de janvier', async () => {
  const r = await lire({ banque: 'postale', edite: '2027-01-08', titulaire: 'MME MARTIN SACHA', comptes: [{ intitule: 'Compte Courant Postal', numero: '01 234 56A 022', du: '2026-12-08', ancien: 5000, au: '2027-01-08', operations: [['2026-12-30', -100, 'ACHAT CB X 29.12.26'], ['2027-01-02', -200, 'ACHAT CB Y 01.01.27']] }] })
  assert.deepEqual(r.comptes[0].operations.map((o) => o.date), ['2026-12-30', '2027-01-02'])
})

test('chaque relevé doit reprendre où s’arrête le précédent', async () => {
  const sept = (await lire(JEU['cm-septembre.pdf'])).comptes[0], oct = (await lire(JEU['cm-octobre.pdf'])).comptes[0], avant = { au: sept.au, solde: sept.nouveau }
  assert.equal(suite(avant, oct), null)
  assert.match(suite(avant, { ...oct, du: '2026-10-10' })!, /Il manque un relevé/)
  assert.match(suite(avant, { ...oct, du: '2026-08-20' })!, /déjà tout compté/)
  assert.match(suite(avant, { ...oct, ancien: 1 })!, /précédent finissait/)
  assert.match(suite({ au: oct.au, solde: 0 }, sept)!, /avant le dernier/)
  assert.equal(suite({ ...avant, au: '2026-10-10', main: true }, { ...oct, du: '2026-10-08', ancien: 1 }), null, 'après une saisie à la main, seule la date compte')
})

test('noms de commerçants : ville, numéros et intermédiaires sont ignorés', () => {
  assert.deepEqual(decouper(['PAIEMENT CB 1308 NANTES', 'SUMUP *BOULANGERIE']), { nature: 'carte', tiers: 'SUMUP *BOULANGERIE' })
  assert.equal(cleTiers('SUMUP *BOULANGERIE', 'carte'), 'BOULANGERIE')
  assert.equal(cleTiers('E.LECLERC 44', 'carte'), cleTiers('LECLERC DRIVE', 'carte'))
  assert.notEqual(cleTiers('LECLERC', 'carte'), cleTiers('STATION LECLERC', 'carte'))
})

test('mémoire : un choix suffit pour un commerçant, trois choix différents se redemandent', () => {
  const s = (cle: string, cible: string, nature: 'carte' | 'virement' = 'carte') => ({ cle, sens: -1, nature, cible }), o = (cle: string, nature: 'carte' | 'virement' = 'carte') => ({ cle, montant: -100, nature })
  assert.deepEqual(rappeler(o('BOULANGERIE DU PORT'), [s('BOULANGERIE DU', 'cat:2')]), { cible: 'cat:2', sur: true })
  assert.deepEqual(rappeler(o('ZARBI'), [s('ZARBI', 'cat:2'), s('ZARBI', 'cat:3'), s('ZARBI', 'cat:2')]), { cible: 'cat:2', sur: false })
  assert.equal(rappeler(o('DUPONT ALEX MARIE', 'virement'), [s('DUPONT ALEX', 'cat:2', 'virement')])?.sur, false)
  assert.equal(rappeler({ ...o('ZARBI'), montant: 100 }, [s('ZARBI', 'cat:2')]), null, 'un remboursement n’est pas un achat')
})

test('virements internes reconnus, prêt et notaire proposés', async () => {
  const comptes: CompteSuivi[] = [], ops = []
  for (const f of ['cm-septembre.pdf', 'lbp-septembre']) for (const c of (await lire(JEU[f])).comptes) {
    comptes.push({ id: comptes.length + 1, iban: c.iban, titulaire: c.titulaire, intitule: c.intitule, type: c.type, jusque: c.au })
    for (const o of c.operations) ops.push({ ...o, id: ops.length + 1, compteId: comptes.length })
  }
  const p = paires(ops, comptes)
  assert.deepEqual(p.map((x) => Math.abs(x.a.montant)).sort(), [30000, 50000])
  assert.ok(p.every((x) => x.sur))
  assert.equal(ops.filter(achatMaison).reduce((s, o) => s + Math.max(0, o.montant), 0), 13000000)
  assert.equal(ops.filter(achatMaison).length, 3)
  const c = [{ id: 4, nom: 'Revolut', type: 'saisi' }, { id: 6, nom: 'Hors comptes', type: 'saisi' }]
  assert.equal(compteVise({ libelle: 'PAIEMENT CB REVOLUT 1234', nature: 'carte' }, c), 4)
  assert.equal(compteVise({ libelle: 'RETRAIT DAB NANTES', nature: 'especes' }, c), 6)
})

test('relevé Sumeria : mois entier, remboursement, prélèvement sans nom et libellé sur deux lignes', async () => {
  const r = await lire(JEU['sumeria-septembre.pdf']), [c] = r.comptes
  assert.deepEqual([r.banque, r.edite, c.nom, c.type, c.numero, c.du, c.ancien, c.au, c.nouveau], ['Sumeria', '2026-09-30', 'Sumeria', 'courant', '23456789', '2026-09-01', 103458, '2026-09-30', 109590])
  assert.deepEqual(c.operations.map((o) => [o.date, o.montant, o.nature, o.tiers]), [
    ['2026-09-04', -2999, 'prelevement', 'ANONYME:2999'], ['2026-09-07', 10000, 'virement', 'MME MARTIN SACHA'], ['2026-09-08', -1299, 'carte', 'FAUX FILMS 4224229'],
    ['2026-09-20', 430, 'carte', 'FAUX BRICOLAGE'],
  ])
  assert.equal(cleTiers('ANONYME:2999', 'prelevement'), 'ANONYME:2999')
  await assert.rejects(lire({ ...JEU['sumeria-septembre.pdf'], comptes: [{ ...JEU['sumeria-septembre.pdf'].comptes[0], nouveau: 5 }] }), /ne donnent pas le nouveau solde/)
})

test('virement vers Sumeria : relié par le nom du compte, ou proposé si l’autre moitié n’est pas arrivée', () => {
  const comptes: CompteSuivi[] = [{ id: 1, iban: null, titulaire: 'MME MARTIN SACHA', intitule: 'Compte Courant Postal', type: 'courant', jusque: '2026-10-08' }, { id: 2, iban: null, titulaire: 'Sacha Martin', intitule: 'NosSous', type: 'courant', jusque: '2026-10-31' }]
  const o = (id: number, compteId: number, date: string, montant: number, libelle: string) => ({ id, compteId, date, montant, libelle, nature: 'virement' as const })
  const depart = o(1, 1, '2026-09-08', -10000, 'VIREMENT INSTANTANE A NOSSOUS'), arrivee = o(2, 2, '2026-09-07', 10000, 'Virement SEPA reçu de MME MARTIN SACHA')
  assert.deepEqual(paires([depart, arrivee], comptes).map((p) => [p.a.id, p.b.id, p.sur]), [[1, 2, true]])
  assert.deepEqual(compteDesigne(depart, comptes), { compte: 2, sur: true })
  assert.equal(compteDesigne(arrivee, comptes), null, 'le relevé de l’autre compte couvre déjà cette date')
  assert.deepEqual(compteDesigne({ ...arrivee, date: '2026-10-13' }, comptes), { compte: 1, sur: false })
})
