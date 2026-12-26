'use client'

import { useEffect, useRef, useState } from 'react'
import type { VieCoffre } from '@/lib/etat'
import { dateFr, euros, nombre } from '@/lib/outils'

const teinte = (rang: number) => (rang < 8 ? `var(--c${rang + 1})` : 'var(--soft)')
const jour = (d: string) => Date.parse(d) / 864e5

/** Une ligne par coffre, de sa création à sa suppression. La liste sous la courbe donne les montants à la date choisie. */
export function VieDesCoffres({ vies }: { vies: VieCoffre[] }) {
  const svg = useRef<SVGSVGElement>(null)
  const [large, setLarge] = useState(false)
  useEffect(() => {
    const m = matchMedia('(min-width:700px)'), f = () => setLarge(m.matches)
    f()
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  const dates = [...new Set(vies.flatMap((v) => v.points.map((p) => p.date)))].sort(), fin = dates.length - 1
  const [choisi, setChoisi] = useState<number | null>(null)
  const i = Math.min(choisi ?? fin, fin), date = dates[i]
  const L = large ? 860 : 330, H = large ? 320 : 250, g = 52, a = jour(dates[0]), z = Math.max(jour(dates[fin]), a + 1)
  const max = Math.max(10000, ...vies.flatMap((v) => v.points.map((p) => p.montant))), dix = 10 ** Math.floor(Math.log10(max))
  const pas = [0.2, 0.5, 1, 2].map((n) => n * dix).find((p) => max / p <= 5)!, haut = Math.ceil(max / pas) * pas
  const x = (d: string) => g + ((jour(d) - a) * (L - g - 14)) / (z - a), y = (n: number) => H - 28 - (Math.max(0, n) / haut) * (H - 42)
  const viser = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect(), ici = ((e.clientX - r.left) * L) / r.width
    setChoisi(dates.reduce((m, d, k) => (Math.abs(x(d) - ici) < Math.abs(x(dates[m]) - ici) ? k : m), 0))
  }
  return <>
    <svg ref={svg} className="vie" viewBox={`0 0 ${L} ${H}`} tabIndex={0} role="img" aria-label="Montant de chaque coffre dans le temps. Les flèches gauche et droite changent la date."
      onPointerMove={viser} onPointerDown={viser} onKeyDown={(e) => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (d) { e.preventDefault(); setChoisi(Math.max(0, Math.min(fin, i + d))) } }}>
      {Array.from({ length: Math.round(haut / pas) + 1 }, (_, n) => <g key={n}><path d={`M${g} ${y(n * pas)}H${L - 14}`} stroke="var(--line)" strokeWidth={n ? 0.6 : 1.4} /><text x={g - 6} y={y(n * pas) + 4} textAnchor="end">{nombre(n * pas)}</text></g>)}
      <text x={g} y={H - 6}>{dateFr(dates[0], true)}</text>{fin > 0 && <text x={L - 14} y={H - 6} textAnchor="end">{dateFr(dates[fin], true)}</text>}
      <path d={`M${x(date)} 14V${H - 28}`} stroke="var(--ink)" strokeDasharray="3 3" />
      {vies.map((v) => {
        const p = v.points.map((q) => [x(q.date), y(q.montant)]), [ox, oy] = p[0], [fx, fy] = p[p.length - 1], c = teinte(v.rang)
        return <g key={v.id}><path d={`M${p.map((q) => q.join(' ')).join('L')}`} fill="none" stroke={c} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={ox} cy={oy} r="4.5" fill="var(--page)" stroke={c} strokeWidth="2.4" />
          {v.ferme ? <path d={`M${fx - 5} ${fy - 5}l10 10m0 -10l-10 10`} stroke={c} strokeWidth="3" /> : p.length > 1 && <circle cx={fx} cy={fy} r="4.5" fill={c} stroke="var(--page)" strokeWidth="1.5" />}</g>
      })}
    </svg>
    <p className="soft row gauche"><span>○ création</span><span>● aujourd’hui</span><span>× suppression</span></p>
    <h3>Le {dateFr(date, true)}</h3>
    <div className="list">{vies.map((v) => {
      const p = v.points.filter((q) => q.date <= date).at(-1)
      return <div className="row" key={v.id}><span className="cle"><i style={{ background: teinte(v.rang) }} /><span><b>{v.nom}</b><br /><span className="soft">Créé le {dateFr(v.debut, true)}{v.ferme && `, supprimé le ${dateFr(v.ferme, true)}`}</span></span></span>
        <b className="num">{!p ? 'pas encore créé' : v.ferme && date >= v.ferme ? 'supprimé' : euros(p.montant)}</b></div>
    })}</div>
  </>
}
