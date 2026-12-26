// Lecture des relevés OFX (format 1 « SGML » et format 2 « XML »).
export type OperationOfx = { fitid: string | null; date: string; montant: number; libelle: string }
export type ReleveOfx = { compte: string; operations: OperationOfx[]; du: string | null; au: string | null; solde: number | null; dateSolde: string | null }

export function decoder(octets: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(octets)
  } catch {
    return new TextDecoder('windows-1252').decode(octets)
  }
}

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const texte = (s: string) =>
  s.replace(/&(amp|lt|gt|quot|apos|nbsp);/gi, (_, e: string) => ENTITES[e.toLowerCase()]).replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n))).replace(/\s+/g, ' ').trim()

const champ = (bloc: string, nom: string) => {
  const m = bloc.match(new RegExp(`<${nom}>([^<\\r\\n]*)`, 'i'))
  return m ? texte(m[1]) || null : null
}

function montant(brut: string | null): number | null {
  if (!brut) return null
  let s = brut.replace(/[\s\u00a0\u202f]/g, '')
  // Le dernier séparateur est celui des décimales, les autres séparent les milliers.
  const i = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'))
  if (i >= 0) s = s.slice(0, i).replace(/[.,]/g, '') + '.' + s.slice(i + 1)
  return /^[+-]?\d*(\.\d*)?$/.test(s) && /\d/.test(s) ? Math.round(Number(s) * 100) : null
}

const date = (brut: string | null) => {
  const m = brut?.match(/^(\d{4})(\d{2})(\d{2})/)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null
}

export function lireOfx(contenu: string): ReleveOfx[] {
  if (!/<OFX>/i.test(contenu)) throw new Error('Ce fichier n’est pas un relevé OFX.')
  const blocs = contenu.match(/<(STMTRS|CCSTMTRS)>[\s\S]*?(?=<\/\1>|<(?:STMTRS|CCSTMTRS)>|$)/gi) ?? []
  const releves = blocs.map((bloc): ReleveOfx => {
    const operations = bloc.split(/<STMTTRN>/i).slice(1).map((b): OperationOfx => {
      const op = b.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0]
      const quand = date(champ(op, 'DTPOSTED'))
      const combien = montant(champ(op, 'TRNAMT'))
      if (!quand || combien === null) throw new Error('Une opération du relevé est illisible. Rien n’a été importé.')
      const nom = champ(op, 'NAME') ?? ''
      const memo = champ(op, 'MEMO') ?? ''
      const libelle = !memo || nom.includes(memo) ? nom : memo.includes(nom) ? memo : `${nom} ${memo}`
      return { fitid: champ(op, 'FITID'), date: quand, montant: combien, libelle: libelle || 'Sans libellé' }
    })
    const solde = bloc.match(/<LEDGERBAL>[\s\S]*?(?=<\/LEDGERBAL>|<AVAILBAL>|$)/i)?.[0] ?? ''
    // Période couverte : celle annoncée par la banque, élargie aux opérations présentes.
    const jours = operations.map((o) => o.date).concat([date(champ(bloc, 'DTSTART')), date(champ(bloc, 'DTEND'))].filter((d) => d !== null)).sort()
    return { compte: champ(bloc, 'ACCTID') ?? '', operations, du: jours[0] ?? null, au: jours.at(-1) ?? null, solde: montant(champ(solde, 'BALAMT')), dateSolde: date(champ(solde, 'DTASOF')) }
  })
  if (!releves.length) throw new Error('Aucun compte trouvé dans ce relevé.')
  return releves
}
