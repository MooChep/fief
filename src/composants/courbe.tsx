import type { Sortie } from '@/lib/etat'
import { dateFr, euros } from '@/lib/outils'
import { lisible } from './libelle'

type Point = { date: string; valeur: number; sorties?: Sortie[] }

/** La fortune à chaque Conseil. Quand elle baisse, les coffres qui ont payé une dépense sont nommés sur le point. */
export function Courbe({ points }: { points: Point[] }) {
  const fin = points.length - 1
  const baisses = points.flatMap((p, i) => (i && p.valeur < points[i - 1].valeur && p.sorties?.length ? [{ ...p, i, sorties: p.sorties }] : []))
  const part = (i: number) => (2.2 + (i * 95.6) / fin) // en % de la largeur
  // Chaque étiquette prend la première rangée libre, pour ne jamais en recouvrir une autre.
  const LARGEUR = 46, HAUTEUR = 64, rangees: number[] = [], etiquettes = baisses.map((b) => {
    const gauche = Math.min(100 - LARGEUR, Math.max(0, part(b.i) - LARGEUR / 2)), libre = rangees.findIndex((bord) => bord <= gauche), rang = libre < 0 ? rangees.length : libre
    rangees[rang] = gauche + LARGEUR + 1
    return { ...b, gauche, rang }
  })
  const L = 640, H = 180, v = points.map((p) => p.valeur), marge = Math.max((Math.max(...v) - Math.min(...v)) * 0.1, 1)
  const bas = Math.min(...v) - marge, haut = Math.max(...v) + marge
  const x = (i: number) => (part(i) * L) / 100, y = (n: number) => H - 4 - ((n - bas) / (haut - bas)) * (H - 24)
  const trace = v.map((n, i) => `${x(i)} ${y(n)}`).join('L')
  return (
    <div style={{ maxWidth: 820, width: '100%', margin: '0 auto' }}>
      <div className="courbe" style={{ paddingTop: rangees.length * HAUTEUR }}>
        {etiquettes.map((e) => <div key={e.date}>
          <i style={{ left: `${part(e.i)}%`, top: e.rang * HAUTEUR + HAUTEUR - 6, height: `calc((100% - ${rangees.length * HAUTEUR}px) * ${y(e.valeur) / H} + ${(rangees.length - e.rang) * HAUTEUR - HAUTEUR + 6}px)` }} />
          <span className="etiquette" style={{ left: `${e.gauche}%`, width: `${LARGEUR}%`, top: e.rang * HAUTEUR }}><b>{e.sorties.map((s) => s.coffre).join(', ')}</b><span className="neg num">{euros(e.sorties.reduce((t, s) => t + s.montant, 0))}</span></span></div>)}
        <svg viewBox={`0 0 ${L} ${H}`} style={{ width: '100%', display: 'block' }} role="img" aria-label={`Le Trésor passe de ${euros(v[0])} à ${euros(v[fin])}`}>
          <path d={`M${trace}L${x(fin)} ${H - 4}L${x(0)} ${H - 4}Z`} fill="var(--or)" opacity=".38" /><path d={`M${trace}`} fill="none" stroke="var(--azur)" strokeWidth="4" strokeLinejoin="round" />
          {points.map((p, i) => <circle key={p.date} cx={x(i)} cy={y(p.valeur)} r={i === fin ? 8 : 5} fill="var(--or)" stroke="var(--azur)" strokeWidth="2"><title>{`${dateFr(p.date, true)} : ${euros(p.valeur)}`}</title></circle>)}
          {baisses.map((b) => <circle key={b.date} cx={x(b.i)} cy={y(b.valeur)} r="8" fill="var(--rouge)" stroke="var(--field)" strokeWidth="2"><title>{`${dateFr(b.date, true)} : ${euros(b.valeur)}`}</title></circle>)}
        </svg>
      </div>
      <div className="row fixe"><span className="soft">{dateFr(points[0].date)}<br /><b>{euros(v[0])}</b></span><span className="soft" style={{ textAlign: 'right' }}>{dateFr(points[fin].date)}<br /><b>{euros(v[fin])}</b></span></div>
      {baisses.length > 0 && <div className="list"><h3>Payé par vos coffres</h3>{baisses.slice().reverse().flatMap((b) => b.sorties.map((s) => <div className="row serre" key={`${b.date}-${s.coffre}`}><span><b>{s.coffre}</b><br /><span className="soft">{dateFr(s.date, true)}, {lisible(s.libelle)}{s.autres > 0 && ` et ${s.autres} autre${s.autres > 1 ? 's' : ''}`}</span></span><span className="neg num">{euros(s.montant)}</span></div>))}</div>}
    </div>
  )
}
