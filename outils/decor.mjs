// Fabrique les bords de parchemin, le cadre enluminé et les frises de public/decor. À relancer après un changement : node outils/decor.mjs
import fs from 'node:fs'

let graine = 7
const hasard = () => ((graine = (graine * 16807) % 2147483647) / 2147483647)
const svg = (l, h, corps) => `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}" viewBox="0 0 ${l} ${h}">${corps}</svg>`
const ecrire = (nom, contenu) => fs.writeFileSync(new URL(`../public/decor/${nom}.svg`, import.meta.url), contenu)

// Parchemin déchiré, découpé en neuf : coins de 24, côtés de 252 qui se raccordent.
function bord(n) {
  const p = [[0, 5]]
  for (let x = 6; x < 300; x += 5 + hasard() * 7) p.push([x, x > 18 && x < 30 || x > 270 && x < 282 ? 5 : 2 + hasard() * 7])
  return p.map(([x, y]) => [[x, y], [300 - y, x], [300 - x, 300 - y], [y, 300 - x]][n])
}
const contour = () => { const d = [0, 1, 2, 3].flatMap((n) => bord(n).filter(([x, y]) => !((x < 6 || x > 294) && (y < 6 || y > 294)))); return 'M' + d.map((c) => c.map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z' }
const trace = contour()
for (const [nom, fond, ombre, trait] of [['parchemin', '#fbf0d2', '#c39a55', '#4a3418'], ['parchemin-nuit', '#1c2743', '#0a0f1d', '#8f7c4e']])
  ecrire(nom, svg(300, 300, `<path d="${trace}" fill="${ombre}" transform="translate(0 2)"/><path d="${trace}" fill="${fond}" stroke="${ombre}" stroke-width="1.2"/><path d="M14 14H286V286H14Z" fill="none" stroke="${trait}" stroke-width="1.6"/>`))

// Cadre enluminé : bande bleue entre deux baguettes d'or, rinceaux crème, anneaux aux coins.
const or = '#d9a62e', bleu = '#1f4a96', encre = '#23180c'
const cote = [0, 1, 2, 3, 4, 5].map((i) => { const x = 48 + i * 34; return `<path d="M${x} 24C${x + 6} 10 ${x + 17} 10 ${x + 17} 20S${x + 8} 28 ${x + 9} 21M${x + 17} 24C${x + 23} 38 ${x + 34} 38 ${x + 34} 26" fill="none" stroke="${encre}" stroke-width="4.6"/><path d="M${x} 24C${x + 6} 10 ${x + 17} 10 ${x + 17} 20S${x + 8} 28 ${x + 9} 21M${x + 17} 24C${x + 23} 38 ${x + 34} 38 ${x + 34} 26" fill="none" stroke="#f4e3b8" stroke-width="2.4"/><circle cx="${x + 26}" cy="17" r="3" fill="${i % 2 ? '#c23b28' : '#5f8a3f'}" stroke="${encre}"/>` }).join('')
const baguette = (y) => `<path d="M0 ${y}H300" stroke="${encre}" stroke-width="6.5"/><path d="M0 ${y}H300" stroke="${or}" stroke-width="4"/><path d="M0 ${y - 1}H300" stroke="#f8dc83" stroke-width="1.2"/>`
const bande = `<path d="M8 10H292V38H8Z" fill="${bleu}"/><g>${cote}</g>${baguette(9)}${baguette(39)}`
const coin = `<circle cx="24" cy="24" r="16" fill="#f4e3b8" stroke="${encre}" stroke-width="1.5"/><circle cx="24" cy="24" r="13" fill="none" stroke="#c23b28" stroke-width="2"/><circle cx="24" cy="24" r="10" fill="none" stroke="#5f8a3f" stroke-width="2"/><path d="M24 15q5 4 0 9q-5-5 0-9M33 24q-4 5-9 0q5-5 9 0M24 33q-5-4 0-9q5 5 0 9M15 24q4-5 9 0q-5 5-9 0" fill="#c23b28" stroke="${encre}"/><circle cx="24" cy="24" r="2.500" fill="${or}" stroke="${encre}"/>`
for (const [nom, fond] of [['enluminure', '#fbf0d2'], ['enluminure-nuit', '#1c2743']])
  ecrire(nom, svg(300, 300, `<path d="M20 20H280V280H20Z" fill="${fond}"/>${[0, 90, 180, 270].map((a) => `<g transform="rotate(${a} 150 150)">${bande}</g>`).join('')}${[0, 90, 180, 270].map((a) => `<g transform="rotate(${a} 150 150)">${coin}</g>`).join('')}`))

// Frise de losanges et grain du papier.
ecrire('losanges', svg(72, 18, `<path d="M0 0H72V18H0Z" fill="#ecc56b"/><path d="M12 2l10 7-10 7L2 9zM60 2l10 7-10 7-10-7z" fill="#c23b28" stroke="${encre}"/><path d="M36 2l10 7-10 7-10-7z" fill="#2f6190" stroke="${encre}"/><path d="M0 1H72M0 17H72" stroke="${encre}" stroke-width="2"/>`))
ecrire('grain', svg(260, 260, `<filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".035 .05" numOctaves="4" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .42  0 0 0 0 .27  0 0 0 0 .08  0 0 0 1.5 -.62"/></filter><path d="M0 0H260V260H0Z" filter="url(#g)" opacity=".5"/>`))

// Liane fleurie pour les coins de page.
const feuille = (x, y, a, c = '#5f8a3f') => `<path transform="translate(${x} ${y}) rotate(${a})" d="M0 0Q8-9 20 0Q8 7 0 0M2 0H14" fill="${c}" stroke="#4a3418" stroke-width="1.5" stroke-linejoin="round"/>`
const fleur = (x, y, r = 5) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((a) => `<circle transform="rotate(${a})" cx="0" cy="-${r}" r="${r * 0.8}" fill="#c23b28" stroke="#4a3418" stroke-width="1.4"/>`).join('')}<circle r="${r * 0.6}" fill="#e3a336" stroke="#4a3418" stroke-width="1.2"/></g>`
ecrire('liane', svg(150, 110, `<path d="M146 6Q96 2 70 20T20 22Q6 26 10 38T24 38M146 6Q148 50 134 68T136 98Q132 108 122 102M100 9Q92 30 76 32T66 42" fill="none" stroke="#5a4a22" stroke-width="2.6" stroke-linecap="round"/>${feuille(112, 6, 60)}${feuille(84, 14, -70)}${feuille(56, 25, 80)}${feuille(44, 25, -60, '#2f6190')}${feuille(143, 40, 130)}${feuille(134, 68, 20, '#e3a336')}${feuille(132, 78, 160)}${fleur(24, 36)}${fleur(66, 44, 4.5)}${fleur(122, 98)}`))
