// Extrait le texte d'un PDF, ligne par ligne, avec la position de chaque morceau.

export type Morceau = { x: number; fin: number; texte: string }
export type Ligne = { page: number; y: number; morceaux: Morceau[] }

const PAGES_MAX = 60

/** pdfjs a besoin d'un module de dessin pour afficher un PDF, pas pour en lire le texte. On s'en passe : il manque sur certaines machines. */
async function moteur() {
  globalThis.DOMMatrix ??= class {} as unknown as typeof DOMMatrix
  return import('pdfjs-dist/legacy/build/pdf.mjs')
}

export async function lirePdf(octets: Uint8Array): Promise<Ligne[]> {
  const { getDocument } = await moteur()
  const chargement = getDocument({ data: octets, verbosity: 0, isEvalSupported: false, useSystemFonts: true })
  try {
    const document = await chargement.promise
    if (document.numPages > PAGES_MAX) throw new Error('trop de pages')
    const lignes: Ligne[] = []
    for (let page = 1; page <= document.numPages; page++) {
      const { items } = await (await document.getPage(page)).getTextContent()
      const morceaux = items.flatMap((i) => {
        // Le texte imprimé de côté, dans la marge, n'est pas du contenu.
        if (!('str' in i) || !i.str.trim() || Math.abs(i.transform[1]) > 0.01) return []
        return [{ x: i.transform[4] as number, y: i.transform[5] as number, fin: (i.transform[4] as number) + i.width, texte: i.str.trim() }]
      }).sort((a, b) => b.y - a.y || a.x - b.x)
      let courante: Ligne | null = null
      for (const { y, ...m } of morceaux) {
        if (!courante || Math.abs(courante.y - y) > 2.5) lignes.push((courante = { page, y, morceaux: [] }))
        courante.morceaux.push(m)
      }
    }
    for (const l of lignes) l.morceaux.sort((a, b) => a.x - b.x)
    return lignes
  } finally {
    await chargement.destroy()
  }
}
