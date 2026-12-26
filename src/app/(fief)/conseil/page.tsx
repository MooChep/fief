import { DeroulerConseil, OuvrirConseil } from '@/composants/conseil'
import { Rattrapage } from '@/composants/rattrapage'
import { reglage } from '@/lib/bd'
import { coffres, conseils, dernierJour, historique, entrer } from '@/lib/etat'
import { aujourdhui, finSuivante, finsPassees, periode } from '@/lib/outils'

export const metadata = { title: 'Le Conseil du Trésor' }

export default async function Page() {
  await entrer()
  const tous = conseils(), c = tous[0]
  if (tous.length > 1) return <Rattrapage conseils={tous} etape={Number(reglage('etape_rattrapage') ?? 0)} />
  if (c) return <DeroulerConseil key={c.bilan.id} c={c} fortuneAvant={coffres().reduce((s, x) => s + x.solde, 0)} />
  const d = historique().at(-1), depart = reglage('depart')!, debut = dernierJour(), jour = aujourdhui()
  return <OuvrirConseil debut={debut} jour={jour} suivante={finSuivante(depart, debut)} passees={finsPassees(depart, debut, jour)} dernier={d ? { periode: periode(d.debut, d.fin), butin: d.recettes - d.depenses, fortune: d.fortune } : null} />
}
