import fs from 'node:fs'
import path from 'node:path'
import { redirect } from 'next/navigation'
import { AssistantDepart } from '@/composants/depart'
import type { Depart } from '@/lib/actions'
import { exiger } from '@/lib/auth'
import { DOSSIER, reglage } from '@/lib/bd'
import { coffres, installe, serments } from '@/lib/etat'
import { aujourdhui } from '@/lib/outils'

export const metadata = { title: 'Le point de départ' }

/** Valeurs proposées : celles d'avant un nouveau départ, sinon donnees/depart.json s'il existe (fichier privé, jamais dans le code). */
function proposition(): Depart {
  const base: Depart = {
    noms: {}, comptes: [{ nom: 'Revolut', type: 'saisi', solde: 0 }],
    coffres: [{ nom: 'Le Donjon de Secours', objectif: 0, pourcentage: 100 }],
    preteurs: [], mensualite: 0, pretDebut: aujourdhui().slice(0, 7),
  }
  try {
    const { comptes, coffres, preteurs, mensualite, pretDebut } = JSON.parse(fs.readFileSync(path.join(DOSSIER, 'depart.json'), 'utf8')) as Partial<Depart>
    // Les comptes courants et les livrets viennent maintenant des relevés.
    Object.assign(base, { comptes: comptes?.filter((c) => c.type === 'saisi') ?? base.comptes, coffres: coffres ?? base.coffres, preteurs: preteurs ?? [], mensualite: mensualite ?? 0, pretDebut: pretDebut ?? base.pretDebut })
  } catch { /* pas de fichier : on garde les valeurs simples */ }
  const gardes = coffres()
  if (gardes.length) {
    base.coffres = gardes.map((c) => ({ id: c.id, nom: c.nom, objectif: c.objectif, pourcentage: c.pourcentage }))
    base.preteurs = serments().preteurs.map((p) => ({ id: p.id, nom: p.nom, montant: p.montant, rang: p.rang }))
    base.mensualite = Number(reglage('mensualite') ?? base.mensualite)
    base.pretDebut = reglage('pret_debut') ?? base.pretDebut
  }
  return base
}

export default async function Page() {
  await exiger()
  if (installe()) redirect('/')
  return <main className="wrap"><AssistantDepart initial={proposition()} /></main>
}
