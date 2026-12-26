import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculer, partager, projeter, verser } from '../src/lib/calcul'
import { categorieProbable, compteVise, motif, paires } from '../src/lib/classement'
import { decoder, lireOfx } from '../src/lib/ofx'
import { centimes, finSuivante, finsPassees, periode, plusMois } from '../src/lib/outils'

const base = {
  comptes: [
    { id: 1, type: 'courant' as const, avant: 100000, saisi: null },
    { id: 2, type: 'courant' as const, avant: 50000, saisi: null },
    { id: 3, type: 'livret' as const, avant: 1000000, saisi: null },
    { id: 4, type: 'saisi' as const, avant: 15000, saisi: 12000 },
  ],
  coffres: [{ id: 1, avant: 565000, pourcentage: 50 }, { id: 2, avant: 400000, pourcentage: 30 }, { id: 3, avant: 200000, pourcentage: 20 }],
  revenus: [10], bourses: 20, recolte: 10, enCheminAvant: 0,
}
const op = (compteId: number, montant: number, x: Partial<{ categorieId: number; coffreId: number; versCompteId: number }> = {}) => ({ compteId, montant, categorieId: null, coffreId: null, versCompteId: null, ...x })

test('exemple du cahier des charges : 4 200 − 3 300 − 230 = 670', () => {
  const r = calculer({ ...base, operations: [op(1, 420000, { categorieId: 10 }), op(1, -330000, { categorieId: 11 }), op(1, -20000, { versCompteId: 4 }), op(1, -30000, { versCompteId: 3 })] })
  assert.equal(r.reste, 67000)
  assert.equal(r.parCategorie[20], 23000)
  assert.deepEqual(r.parts, { 1: 33500, 2: 20100, 3: 13400 })
  assert.equal(r.final[3], 1030000)
  assert.equal(r.fortune, 1165000 + 67000)
  assert.ok(r.juste)
})

test('dépense payée par un coffre, remboursement et mois négatif', () => {
  const r = calculer({ ...base, operations: [op(1, -80000, { coffreId: 2 }), op(1, -90000, { categorieId: 11 }), op(2, 5000, { categorieId: 11 })] })
  assert.equal(r.depenses, 85000 + 3000)
  assert.equal(r.reste, -88000)
  assert.equal(r.coffres[2], 400000 - 80000 - 26400)
  assert.ok(r.juste)
})

test('virement entre comptes courants : neutre, même si un seul côté est arrivé', () => {
  const un = calculer({ ...base, operations: [op(1, -40000, { versCompteId: 2 })] })
  assert.equal(un.enChemin, 40000)
  assert.equal(un.reste, -3000)
  assert.ok(un.juste)
  const deux = calculer({ ...base, operations: [op(1, -40000, { versCompteId: 2 }), op(2, 40000, { versCompteId: 1 })] })
  assert.equal(deux.enChemin, 0)
  assert.equal(deux.final[2], 90000)
  assert.ok(deux.juste)
})

test('les arrondis ne perdent aucun centime', () => {
  for (const m of [100, 1, -1, 99999, -12345]) {
    const p = partager(m, [{ id: 1, pourcentage: 33 }, { id: 2, pourcentage: 33 }, { id: 3, pourcentage: 34 }])
    assert.equal(p[1] + p[2] + p[3], m)
  }
})

test('prêt : une personne, puis deux à parts égales, puis la dernière seule', () => {
  const p = [{ id: 1, du: 6000000, rang: 2 }, { id: 2, du: 4000000, rang: 2 }, { id: 3, du: 3000000, rang: 1 }]
  assert.deepEqual(verser(p, 80000).versements, [{ id: 3, montant: 80000 }])
  const relais = verser([p[0], p[1], { ...p[2], du: 40000 }], 80000)
  assert.deepEqual(relais.versements, [{ id: 3, montant: 40000 }, { id: 1, montant: 20000 }, { id: 2, montant: 20000 }])
  const bout = verser([{ ...p[0], du: 100000 }, { ...p[1], du: 10000 }, { ...p[2], du: 0 }], 80000)
  assert.deepEqual(bout.versements, [{ id: 1, montant: 70000 }, { id: 2, montant: 10000 }])
  assert.equal(verser([{ id: 1, du: 100, rang: 1 }], 300).surplus, 200)
  assert.deepEqual(projeter(p, 80000), { 3: { debut: 1, fin: 38 }, 1: { debut: 38, fin: 163 }, 2: { debut: 38, fin: 138 } })
})

const SGML = `OFXHEADER:100\r\nCHARSET:1252\r\n\r\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>EUR<BANKACCTFROM><BANKID>1<ACCTID>0001<ACCTTYPE>CHECKING</BANKACCTFROM>
<BANKTRANLIST><DTSTART>20261215<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261220120000[0:GMT]<TRNAMT>-1 234,56<FITID>A1<NAME>CB CAFÉ &amp; CIE<MEMO>CARTE 4587</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261231<TRNAMT>+2350.00<FITID>A2<NAME>VIR SALAIRE</STMTTRN></BANKTRANLIST><LEDGERBAL><BALAMT>1115.44<DTASOF>20270115</LEDGERBAL><AVAILBAL><BALAMT>9.00<DTASOF>20270115</AVAILBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`

test('OFX SGML en Windows-1252', () => {
  const [r] = lireOfx(decoder(Buffer.from(SGML, 'latin1')))
  assert.equal(r.compte, '0001')
  assert.deepEqual(r.operations[0], { fitid: 'A1', date: '2026-12-20', montant: -123456, libelle: 'CB CAFÉ & CIE CARTE 4587' })
  assert.equal(r.operations[1].montant, 235000)
  assert.equal(r.solde, 111544)
})

test('OFX XML avec deux comptes, et fichiers refusés', () => {
  const s = (id: string) => `<STMTTRNRS><STMTRS><BANKACCTFROM><ACCTID>${id}</ACCTID></BANKACCTFROM><BANKTRANLIST><STMTTRN><DTPOSTED>20270102</DTPOSTED><TRNAMT>-5</TRNAMT><FITID>9</FITID><NAME>X</NAME></STMTTRN></BANKTRANLIST></STMTRS></STMTTRNRS>`
  const r = lireOfx(`<?xml version="1.0"?><OFX>${s('1')}${s('2')}</OFX>`)
  assert.deepEqual(r.map((x) => [x.compte, x.operations.length, x.operations[0].montant, x.solde]), [['1', 1, -500, null], ['2', 1, -500, null]])
  assert.throws(() => lireOfx('Date;Montant'))
  assert.throws(() => lireOfx('<OFX><STMTRS><STMTTRN><DTPOSTED>20270102<TRNAMT>abc</STMTTRN></STMTRS></OFX>'))
})

test('classement', () => {
  assert.equal(motif('PAIEMENT CB 1512 CARREFOUR NANTES 4587XX'), 'CARREFOUR NANTES')
  assert.equal(categorieProbable('CB UBER EATS PARIS', -2000), 'Taverne et loisirs')
  assert.equal(categorieProbable('VIR SALAIRE DECEMBRE', 200000), 'Récoltes')
  assert.equal(categorieProbable('CB MKTPL', -2000), null)
  const c = [{ id: 1, nom: 'Crédit Mutuel', type: 'courant' }, { id: 3, nom: 'Livret A Ilan', type: 'livret' }, { id: 5, nom: 'Livret A Camille', type: 'livret' }, { id: 4, nom: 'Revolut', type: 'saisi' }, { id: 6, nom: 'Hors comptes', type: 'saisi' }]
  assert.equal(compteVise('CB REVOLUT 1234', c, 1), 4)
  assert.equal(compteVise('RETRAIT DAB NANTES', c, 1), 6)
  assert.equal(compteVise('VIR LIVRET A', c, 1), null, 'deux livrets A : on demande')
  const o = (id: number, compteId: number, date: string, montant: number, libelle = 'VIR COMMUN') => ({ id, compteId, date, montant, libelle })
  assert.equal(paires([o(1, 1, '2027-01-02', -100), o(2, 2, '2027-01-04', 100), o(3, 2, '2027-01-20', 100)]).length, 1)
})

test('montants et dates', () => {
  assert.equal(centimes('1 234,56 €'), 123456)
  assert.equal(centimes('12,345'), null)
  assert.equal(centimes(''), null)
  assert.equal(plusMois('2027-01-31', 1), '2027-02-28')
  assert.equal(periode('2026-12-09', '2027-01-09'), 'du 10 décembre 2026 au 9 janvier 2027')
  assert.deepEqual(finsPassees('2026-08-09', '2026-08-09', '2026-12-26'), ['2026-09-09', '2026-10-09', '2026-11-09', '2026-12-09'])
  assert.deepEqual(finsPassees('2026-08-09', '2026-12-09', '2027-01-09'), [])
  assert.deepEqual(finsPassees('2026-08-09', '2026-12-09', '2027-01-10'), ['2027-01-09'])
  assert.equal(finSuivante('2026-08-31', '2027-02-28'), '2027-03-31')
})
