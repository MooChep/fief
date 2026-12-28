import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculer, partager, projeter, verser } from '../src/lib/calcul'
import { categorieProbable } from '../src/lib/classement'
import { centimes, moisAttendus, plusMois } from '../src/lib/outils'

const base = {
  comptes: [
    { id: 1, detaille: true, avant: 100000, saisi: null },
    { id: 2, detaille: true, avant: 50000, saisi: null },
    { id: 3, detaille: false, avant: 1000000, saisi: null },
    { id: 4, detaille: false, avant: 15000, saisi: 12000 },
  ],
  coffres: [{ id: 1, avant: 565000, pourcentage: 50 }, { id: 2, avant: 400000, pourcentage: 30 }, { id: 3, avant: 200000, pourcentage: 20 }],
  revenus: [10], bourses: 20, recolte: 10, maison: 30, enCheminAvant: 0,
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

test('achat de la maison : hors du budget, mais bien pris dans les coffres', () => {
  const r = calculer({ ...base, operations: [op(1, 420000, { categorieId: 10 }), op(1, 500000, { categorieId: 30 }), op(1, -800000, { categorieId: 30 })] })
  assert.equal(r.recettes, 420000)
  assert.equal(r.depenses, 3000)
  assert.equal(r.maison, -300000)
  assert.equal(r.reste, 420000 - 3000 - 300000)
  assert.ok(r.juste)
})

test('catégories reconnues par des mots connus', () => {
  assert.equal(categorieProbable('UBER EATS PARIS', -2000), 'Taverne et loisirs')
  assert.equal(categorieProbable('VIR SALAIRE DECEMBRE', 200000), 'Récoltes')
  assert.equal(categorieProbable('MKTPL', -2000), null)
})

test('montants et dates', () => {
  assert.equal(centimes('1 234,56 €'), 123456)
  assert.equal(centimes('12,345'), null)
  assert.equal(centimes(''), null)
  assert.equal(plusMois('2027-01-31', 1), '2027-02-28')
  assert.deepEqual(moisAttendus('2026-08-10', '2026-12-26'), ['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'])
  assert.deepEqual(moisAttendus('2026-12-10', '2027-01-12'), [], 'les relevés du mois arrivent vers le 12')
  assert.deepEqual(moisAttendus('2026-12-10', '2027-01-13'), ['2027-01-01'])
  assert.deepEqual(moisAttendus('2026-12-31', '2027-01-28', true), [], 'Sumeria : le mois doit être fini')
  assert.deepEqual(moisAttendus('2026-12-31', '2027-02-01', true), ['2027-01-01'])
})
