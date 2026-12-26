import fs from 'node:fs'
import path from 'node:path'
import { redirect } from 'next/navigation'
import { AssistantDepart } from '@/composants/depart'
import type { Depart } from '@/lib/actions'
import { exiger } from '@/lib/auth'
import { DOSSIER } from '@/lib/bd'
import { installe } from '@/lib/etat'
import { aujourdhui } from '@/lib/outils'

export const metadata = { title: 'Le point de départ' }

// Les périodes vont du 10 au 9 : on part des soldes du 9 août 2026 au soir.
const DEPART = '2026-08-09'

/** Valeurs proposées, complétées par donnees/depart.json s'il existe (fichier privé, jamais dans le code). */
function proposition(): Depart {
  const base: Depart = {
    date: DEPART < aujourdhui() ? DEPART : aujourdhui(),
    comptes: [{ nom: 'Compte courant', type: 'courant', solde: 0 }, { nom: 'Livret A', type: 'livret', solde: 0 }, { nom: 'Revolut', type: 'saisi', solde: 0 }],
    coffres: [{ nom: 'Le Donjon de Secours', objectif: 0, pourcentage: 100 }],
    preteurs: [], mensualite: 0, pretDebut: aujourdhui().slice(0, 7),
  }
  try {
    return { ...base, ...JSON.parse(fs.readFileSync(path.join(DOSSIER, 'depart.json'), 'utf8')) }
  } catch {
    return base
  }
}

export default async function Page() {
  await exiger()
  if (installe()) redirect('/')
  return <main className="wrap"><AssistantDepart initial={proposition()} jour={aujourdhui()} /></main>
}
