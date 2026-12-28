import { DeroulerConseil, OuvrirConseil, RepartirDeZero } from '@/composants/conseil'
import { Rattrapage } from '@/composants/rattrapage'
import { reglage } from '@/lib/bd'
import { ancienImport, coffres, conseils, dernierJour, historique, moisEntier, entrer } from '@/lib/etat'
import { aujourdhui, moisAttendus, deMois, plusMois } from '@/lib/outils'

export const metadata = { title: 'Le Conseil du Trésor' }

export default async function Page() {
  await entrer()
  if (ancienImport()) return <RepartirDeZero />
  const tous = conseils(), c = tous[0]
  if (tous.length > 1) return <Rattrapage conseils={tous} etape={Number(reglage('etape_rattrapage') ?? 0)} />
  if (c) return <DeroulerConseil key={c.bilan.id} c={c} fortuneAvant={coffres().reduce((s, x) => s + x.solde, 0)} />
  const d = historique().at(-1), debut = dernierJour()
  return <OuvrirConseil attendus={moisAttendus(debut, aujourdhui(), moisEntier())} prochain={plusMois(debut, 1)} dernier={d ? { mois: deMois(d.fin), butin: d.recettes - d.depenses + d.maison, fortune: d.fortune } : null} />
}
