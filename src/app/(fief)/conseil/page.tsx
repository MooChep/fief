import { DeroulerConseil, OuvrirConseil } from '@/composants/conseil'
import { coffres, conseil, dernierJour, historique, entrer } from '@/lib/etat'
import { aujourdhui, periode } from '@/lib/outils'

export const metadata = { title: 'Le Conseil du Trésor' }

export default async function Page() {
  await entrer()
  const c = conseil()
  if (c) return <DeroulerConseil key={c.bilan.id} c={c} fortuneAvant={coffres().reduce((s, x) => s + x.solde, 0)} />
  const d = historique().at(-1)
  return <OuvrirConseil debut={dernierJour()} jour={aujourdhui()} dernier={d ? { periode: periode(d.debut, d.fin), butin: d.recettes - d.depenses, fortune: d.fortune } : null} />
}
