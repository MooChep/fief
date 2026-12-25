import { dateFr, euros } from '@/lib/outils'

export function Courbe({ points }: { points: { date: string; valeur: number }[] }) {
  const L = 640, H = 180, v = points.map((p) => p.valeur), marge = Math.max((Math.max(...v) - Math.min(...v)) * 0.1, 1)
  const bas = Math.min(...v) - marge, haut = Math.max(...v) + marge
  const x = (i: number) => 14 + (i * (L - 28)) / (points.length - 1), y = (n: number) => H - 4 - ((n - bas) / (haut - bas)) * (H - 24)
  const trace = v.map((n, i) => `${x(i)} ${y(n)}`).join('L'), fin = points.length - 1
  return (
    <div style={{ maxWidth: 820, width: '100%', margin: '0 auto' }}><svg viewBox={`0 0 ${L} ${H}`} style={{ width: '100%', display: 'block' }} role="img" aria-label={`Le Trésor passe de ${euros(v[0])} à ${euros(v[fin])}`}>
      <path d={`M${trace}L${x(fin)} ${H - 4}L14 ${H - 4}Z`} fill="var(--or)" opacity=".38" /><path d={`M${trace}`} fill="none" stroke="var(--azur)" strokeWidth="4" strokeLinejoin="round" />
      {points.map((p, i) => <circle key={p.date} cx={x(i)} cy={y(p.valeur)} r={i === fin ? 8 : 5} fill="var(--or)" stroke="var(--azur)" strokeWidth="2"><title>{`${dateFr(p.date, true)} : ${euros(p.valeur)}`}</title></circle>)}
    </svg>
    <div className="row fixe"><span className="soft">{dateFr(points[0].date)}<br /><b>{euros(v[0])}</b></span><span className="soft" style={{ textAlign: 'right' }}>{dateFr(points[fin].date)}<br /><b>{euros(v[fin])}</b></span></div></div>
  )
}
