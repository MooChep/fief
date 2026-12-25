'use client'

import { useRef, useState } from 'react'

const demande = (projet: string) => `Tu nommes les coffres d’une application de budget familial au thème médiéval et humoristique. Propose 5 noms courts en français (4 mots maximum) pour un projet d’épargne : « ${projet.trim() || 'décris ton projet ici'} ». Le nom doit faire sourire et laisser deviner le projet. Exemples : « La Nouvelle Monture » pour une voiture, « La Grande Croisade » pour des vacances. Réponds uniquement avec la liste.`

/** Prépare un texte à coller dans l'IA gratuite de son choix pour trouver un nom de coffre. */
export function DemanderNom() {
  const [projet, setProjet] = useState(''), [etat, setEtat] = useState('')
  const zone = useRef<HTMLTextAreaElement>(null)
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(demande(projet))
      setEtat('Copié')
    } catch {
      zone.current?.select()
      setEtat('Texte sélectionné, copiez-le')
    }
  }
  return (
    <details>
      <summary>Trouver un nom médiéval avec une IA</summary>
      <div className="forge">
        <label className="champ">Que voulez-vous financer ?<input type="text" maxLength={120} placeholder="Par exemple : vacances à la mer" value={projet} onChange={(e) => { setProjet(e.target.value); setEtat('') }} /></label>
        <p className="soft">Copiez ce texte dans l’IA de votre choix, puis recopiez le nom qui vous fait rire.</p>
        <textarea ref={zone} readOnly rows={6} value={demande(projet)} aria-label="Texte à copier" />
        <div className="row gauche"><button type="button" onClick={copier}>Copier le texte</button><span role="status">{etat}</span></div>
      </div>
    </details>
  )
}
