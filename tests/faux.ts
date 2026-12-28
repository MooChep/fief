// Fabrique de faux relevés PDF, avec la même mise en page que les vrais et des noms inventés.
type Op = [date: string, montant: number, ...libelle: string[]]
type FauxCompte = { intitule: string; numero: string; iban?: string; du: string; ancien: number; au: string; operations: Op[]; /** Pour fabriquer un relevé faux. */ nouveau?: number }
export type Faux = { banque: 'mutuel' | 'postale' | 'sumeria'; edite: string; titulaire: string; comptes: FauxCompte[]; seuls?: { intitule: string; numero: string; au: string; solde: number }[] }

type Mot = [x: number, texte: string]
const PAR_PAGE = 46
const argent = (n: number, millier: string) => (Math.abs(n) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, millier)
const jour = (iso: string) => iso.split('-').reverse().join('/')

/** Un PDF minimal : une police standard, des mots posés à une position. */
function pdf(pages: Mot[][][]): Uint8Array {
  const objets: string[] = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}]>>`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>']
  pages.forEach((lignes, i) => {
    const flux = lignes.flatMap((mots, n) => mots.map(([x, t]) => `BT /F1 8 Tf ${x} ${800 - n * 12} Td (${t.replace('€', '\x80').replace(/[\\()]/g, '\\$&')}) Tj ET`)).join('\n')
    objets.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + i * 2} 0 R>>`, `<</Length ${flux.length}>>stream\n${flux}\nendstream`)
  })
  let s = '%PDF-1.4\n'
  const positions = objets.map((o, i) => { const p = s.length; s += `${i + 1} 0 obj\n${o}\nendobj\n`; return p }), table = s.length
  s += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${positions.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${objets.length + 1}/Root 1 0 R>>\nstartxref\n${table}\n%%EOF`
  return new Uint8Array(Buffer.from(s, 'latin1'))
}

const euro = (n: number) => (n / 100).toFixed(2)
function sumeria(r: Faux): Uint8Array {
  const [c] = r.comptes, page: Mot[][] = [[[40, 'Relevé de compte']], [[40, `Période du ${jour(c.du)} au ${jour(c.au)}`]], [[40, 'Intitulé du compte'], [153, `: ${c.intitule}`]], [[40, 'Titulaire'], [153, `: ${r.titulaire}`]], [[40, 'N° de compte'], [153, `: ${c.numero}`]], [[40, 'IBAN'], [153, `: ${c.iban}`]],
    [[288, `Solde confirmé du compte au ${jour(c.du)} : ${euro(c.ancien)} €`]], [[404, 'Débit'], [455, 'Crédit']]]
  let solde = c.ancien
  for (const [date, n, premiere, ...suite] of c.operations) {
    solde += n
    page.push([[45, jour(date).slice(0, 5)], [122, jour(date).slice(0, 5)], [199, premiere], [n < 0 ? 404 : 455, euro(Math.abs(n))], [507, euro(solde)]], ...suite.map((t): Mot[] => [[199, t]]), [[199, 'Réf. interne :']], [[199, '94877f60-2948-4bea']], [])
  }
  page.push([[288, `Solde confirmé du compte au ${jour(c.au)} : ${euro(c.nouveau ?? solde)} €`]], [[204, 'contact@sumeria.eu']])
  return pdf([page])
}

export function fauxPdf(r: Faux): Uint8Array {
  if (r.banque === 'sumeria') return sumeria(r)
  const mutuel = r.banque === 'mutuel', pages: Mot[][][] = []
  const montant = (n: number): Mot => [n < 0 ? 440 : 520, argent(n, mutuel ? '.' : ' ')], colonnes: Mot[] = mutuel ? [[40, 'Date'], [90, 'Date valeur'], [150, 'Opération'], [430, 'Débit EUROS'], [510, 'Crédit EUROS']] : [[40, 'Date'], [90, 'Opérations'], [440, 'Débit (¤)'], [520, 'Crédit (¤)']]
  const [a, m, j] = r.edite.split('-').map(Number), edite = `${j} ${new Date(Date.UTC(a, m - 1, j)).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' })} ${a}`
  let page: Mot[][] = []
  const nouvelle = (entete?: Mot[][]) => {
    page = mutuel ? [[[40, 'RELEVE ET INFORMATIONS BANCAIRES']], [[40, edite]]] : pages.length ? [[[300, `Relevé n° 9 | ${jour(r.edite)}`]]] : [[[40, 'Relevé de vos comptes - n° 9'], [350, `Relevé édité le ${edite}`]], [[40, 'La Banque Postale']], [[300, 'Relevé n° 9 | page']], [[40, r.titulaire]]]
    if (entete) page.push(...entete)
    pages.push(page)
  }
  nouvelle()
  const situation = () => {
    if (!r.seuls?.length) return
    const [x, y, z] = r.seuls[0].au.split('-').map(Number)
    page.push([[40, `${mutuel ? 'SITUATION DE VOS AUTRES COMPTES en euros' : 'Situation de vos comptes'} au ${z} ${new Date(Date.UTC(x, y - 1, z)).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' })} ${x}`]])
    for (const s of r.seuls) page.push([[40, mutuel ? `${s.numero} ${s.intitule}` : `${s.intitule} n° ${s.numero}`], [500, `+ ${argent(s.solde, mutuel ? '.' : ' ')}${mutuel ? '' : ' ¤'}`]])
  }
  if (!mutuel) situation()
  for (const c of r.comptes) {
    const titre = (suite: string): Mot[][] => mutuel ? [[[40, `${c.intitule} N° ${c.numero} en euros`]], [[40, `TITULAIRE(S) : ${r.titulaire}`]], colonnes] : [[[40, `${suite ? 'Vos opérations ' : ''}${c.intitule} n° ${c.numero}${suite}`]], colonnes]
    page.push(...titre(''))
    if (!mutuel && c.iban) page.splice(-1, 0, [[40, `IBAN : ${c.iban} | BIC : FAUXFRPP`]])
    page.push([[150, mutuel ? `SOLDE CREDITEUR AU ${jour(c.du)}` : `Ancien solde au ${jour(c.du)}`], [520, argent(c.ancien, mutuel ? '.' : ' ')]])
    for (const [date, n, ...libelle] of c.operations) {
      if (page.length + libelle.length > PAR_PAGE) nouvelle(titre(' (suite)'))
      page.push(mutuel ? [[40, jour(date)], [90, jour(date)], [150, libelle[0]], montant(n)] : [[40, jour(date).slice(0, 5)], [90, libelle[0]], montant(n)])
      for (const l of libelle.slice(1)) page.push([[mutuel ? 150 : 90, l]])
    }
    const nouveau = c.nouveau ?? c.ancien + c.operations.reduce((s, o) => s + o[1], 0)
    page.push([[150, mutuel ? `SOLDE CREDITEUR AU ${jour(c.au)}` : `Nouveau solde au ${jour(c.au)}`], [520, argent(nouveau, mutuel ? '.' : ' ')]])
    if (mutuel && c.iban) page.push([[40, `IBAN : ${c.iban}`]])
  }
  if (mutuel) { situation(); page.push([[40, 'www.creditmutuel.fr']]) }
  return pdf(pages)
}

const A = 'FR7610278000010001234567801', B = 'FR7620041000010123456A02201'
const courses = (mois: string, ville: string): Op[] => [[`${mois}-14`, -5240, `PAIEMENT CB 1308 ${ville}`, 'E.LECLERC CARTE 12345678'], [`${mois}-20`, -1890, `PAIEMENT CB 1908 ${ville}`, 'SUMUP *BOULANGERIE DU CARTE 12345678'], [`${mois}-28`, -4999, 'PRLV SEPA FAUX TELECOM', 'REFERENCE : ABC123']]

/** Deux mois, deux banques : salaires, virements internes, prêt et achat de la maison. */
export const JEU: Record<string, Faux> = {
  'cm-septembre.pdf': {
    banque: 'mutuel', edite: '2026-09-10', titulaire: 'M DUPONT ALEX', comptes: [
      { intitule: 'C/C EUROCOMPTE', numero: '00012345601', iban: A, du: '2026-08-10', ancien: 160000, au: '2026-09-10', operations: [...courses('2026-08', 'NANTES'), ['2026-08-29', 210000, 'VIR FAUSSE ENTREPRISE', 'SALAIRE AOUT'], ['2026-08-30', -50000, 'VIR M DUPONT ALEX', 'EPARGNE'], ['2026-09-02', 6000000, 'VIR M TANTE GERTRUDE', 'PRET MAISON'], ['2026-09-03', 7000000, 'VIR MME COUSINE BERTHE', 'PRET MAISON'], ['2026-09-07', -13250000, 'VIR SEPA OFFICE NOTARIAL FAUX', 'ACHAT MAISON'], ['2026-09-08', -30000, 'VIR MME MARTIN SACHA', 'COURSES COMMUNES']] },
      { intitule: 'LIVRET BLEU', numero: '00012345602', du: '2026-08-10', ancien: 800000, au: '2026-09-10', operations: [['2026-08-30', 50000, 'VIR M DUPONT ALEX', 'EPARGNE']] },
    ],
  },
  'cm-octobre.pdf': {
    banque: 'mutuel', edite: '2026-10-12', titulaire: 'M DUPONT ALEX', comptes: [
      { intitule: 'C/C EUROCOMPTE', numero: '00012345601', iban: A, du: '2026-09-10', ancien: 160000 - 5240 - 1890 - 4999 + 210000 - 50000 + 13000000 - 13250000 - 30000, au: '2026-10-12', operations: [...courses('2026-09', 'REZE'), ['2026-09-29', 210000, 'VIR FAUSSE ENTREPRISE', 'SALAIRE SEPTEMBRE']] },
      { intitule: 'LIVRET BLEU', numero: '00012345602', du: '2026-09-10', ancien: 850000, au: '2026-10-11', operations: [] },
    ],
  },
  // Les fichiers de La Banque Postale arrivent sans extension.
  'lbp-septembre': {
    banque: 'postale', edite: '2026-09-08', titulaire: 'MME MARTIN SACHA', seuls: [{ intitule: 'Livret Jeune Swing', numero: '012 3456789 V', au: '2026-09-08', solde: 160000 }], comptes: [
      { intitule: 'Compte Courant Postal', numero: '01 234 56A 022', iban: B, du: '2026-08-07', ancien: 120000, au: '2026-09-08', operations: [...Array.from({ length: 30 }, (_, i): Op => [`2026-08-${String(10 + (i % 18)).padStart(2, '0')}`, -1000 - i, `ACHAT CB FAUX MARCHE ${String(9 + (i % 18)).padStart(2, '0')}.08.26`, 'CARTE NUMERO 123']), ['2026-08-28', 190000, 'VIREMENT DE FAUSSE ECOLE', 'SALAIRE'], ['2026-09-08', 30000, 'VIREMENT DE M DUPONT ALEX', 'COURSES COMMUNES'], ['2026-09-08', -10000, 'VIREMENT INSTANTANE A NOSSOUS']] },
      { intitule: 'Livret A', numero: '012 3456780 F', du: '2026-08-07', ancien: 1000000, au: '2026-09-08', operations: [] },
    ],
  },
  'lbp-octobre': {
    banque: 'postale', edite: '2026-10-08', titulaire: 'MME MARTIN SACHA', seuls: [{ intitule: 'Livret Jeune Swing', numero: '012 3456789 V', au: '2026-10-08', solde: 160000 }], comptes: [
      { intitule: 'Compte Courant Postal', numero: '01 234 56A 022', iban: B, du: '2026-09-08', ancien: 120000 - 30435 + 190000 + 30000 - 10000, au: '2026-10-08', operations: [['2026-09-15', -1500, 'ACHAT CB FAUX MARCHE 14.09.26', 'CARTE NUMERO 123'], ['2026-09-28', 190000, 'VIREMENT DE FAUSSE ECOLE', 'SALAIRE'], ['2026-10-01', -2500, 'ACHAT CB ECHOPPE INCONNUE 30.09.26', 'CARTE NUMERO 123']] },
      { intitule: 'Livret A', numero: '012 3456780 F', du: '2026-09-08', ancien: 1000000, au: '2026-10-08', operations: [] },
    ],
  },
  'sumeria-septembre.pdf': {
    banque: 'sumeria', edite: '2026-09-30', titulaire: 'Sacha Martin', comptes: [{ intitule: 'NosSous', numero: '23456789', iban: 'FR7617598000010001234567890', du: '2026-09-01', ancien: 103458, au: '2026-09-30', operations: [
      ['2026-09-04', -2999, 'Prélèvement automatique :', 'Réf. externe : 47875325'], ['2026-09-07', 10000, 'Virement SEPA reçu de MME MARTIN SACHA', 'pour ""', 'Réf. externe :', 'bc6515e2-f688'],
      ['2026-09-08', -1299, 'Paiement carte 1234 : FAUX FILMS', '4224229', 'Réf. externe : 749'], ['2026-09-20', 430, 'Remboursement de FAUX BRICOLAGE sur', 'carte 1234', 'Réf. externe : 750']] }],
  },
  'sumeria-octobre.pdf': {
    banque: 'sumeria', edite: '2026-10-31', titulaire: 'Sacha Martin', comptes: [{ intitule: 'NosSous', numero: '23456789', iban: 'FR7617598000010001234567890', du: '2026-10-01', ancien: 109590, au: '2026-10-31', operations: [
      ['2026-10-04', -2999, 'Prélèvement automatique :', 'Réf. externe : 51393842'], ['2026-10-13', 10000, 'Virement SEPA reçu de MME MARTIN SACHA', 'pour ""']] }],
  },
}
