'use client'

import { useState } from 'react'
import { ajouterOperation, passerReleve, retirerOperation } from '@/lib/actions'
import type { Compte, Conseil } from '@/lib/etat'
import { dateFr, euros, plusJours } from '@/lib/outils'
import { Euros, Message, Montant, useAction } from './base'

/** « Victuailles (courses) » quand le mode d'adaptation est actif. */
export const traduit = (c: Conseil, nom: string, clair: string) => (c.adaptation && clair ? `${nom} (${clair})` : nom)

/** Saisie des opérations d'un compte sans fichier, sur toutes les périodes ouvertes. */
export function SaisieManuelle({ conseils, compte, fermer }: { conseils: Conseil[]; compte: Compte; fermer: () => void }) {
  const { occupe, reponse, lancer } = useAction()
  const c = conseils[0], dernier = conseils[conseils.length - 1], min = plusJours(c.bilan.debut, 1), max = dernier.bilan.fin
  const [date, setDate] = useState(min), [montant, setMontant] = useState<number | null>(null), [libelle, setLibelle] = useState('')
  const [choix, setChoix] = useState(() => `cat:${c.categories.find((x) => x.sens === 'depense')?.id}`)
  const operations = conseils.flatMap((x) => x.operations).filter((o) => o.manuelle && o.compteId === compte.id)
  const genre = (o: (typeof operations)[number]) => o.versCompteId !== null ? `virement ${o.montant < 0 ? 'vers' : 'depuis'} ${c.comptes.find((x) => x.id === o.versCompteId)?.nom}`
    : o.coffreId !== null ? `payé par ${c.coffres.find((x) => x.id === o.coffreId)?.nom}` : c.categories.find((x) => x.id === o.categorieId)?.nom
  const cats = (sens: string) => c.categories.filter((x) => x.sens === sens).map((x) => <option key={x.id} value={`cat:${x.id}`}>{traduit(c, x.nom, x.description)}</option>)
  const autres = c.comptes.filter((x) => x.id !== compte.id)
  const ajouter = () => lancer(() => ajouterOperation({ compteId: compte.id, date, montant: Math.abs(montant ?? 0), libelle, choix }), () => { setMontant(null); setLibelle('') })
  return (
    <div className={'forge' + (occupe ? ' occupe' : '')}><h3>{compte.nom}, à la main</h3><p className="soft">Recopiez les opérations depuis le site ou le relevé papier de la banque.</p>
      {operations.length > 0 && <div className="list">{operations.map((o) => <div className="row fixe" key={o.id}><span><b>{o.libelle}</b><br /><span className="soft">{dateFr(o.date)}, {genre(o)}</span></span>
        <span className="row fixe"><Euros n={o.montant} plus /><button className="croix" aria-label={`Retirer ${o.libelle}`} onClick={() => lancer(() => retirerOperation(o.id))}>×</button></span></div>)}</div>}
      <div className="saisie">
        <label>Date<input type="date" min={min} max={max} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label>Montant en €<Montant valeur={montant} change={(n) => setMontant(Math.abs(n))} /></label>
        <label className="large">Libellé<input type="text" maxLength={80} placeholder="Par exemple : courses" value={libelle} onChange={(e) => setLibelle(e.target.value)} /></label>
        <label className="large">Genre<select value={choix} onChange={(e) => setChoix(e.target.value)}>
          <optgroup label="Dépense">{cats('depense')}</optgroup><optgroup label="Revenu">{cats('revenu')}</optgroup>
          <optgroup label="Payé par un coffre">{c.coffres.map((x) => <option key={x.id} value={`cof:${x.id}`}>{x.nom}</option>)}</optgroup>
          <optgroup label="Virement vers">{autres.map((x) => <option key={x.id} value={`vers:${x.id}`}>{x.nom}</option>)}</optgroup>
          <optgroup label="Virement venant de">{autres.map((x) => <option key={x.id} value={`de:${x.id}`}>{x.nom}</option>)}</optgroup></select></label>
      </div>
      <p className="soft">Solde calculé au {dateFr(max)} : <b>{euros(dernier.calcul.attendu[compte.id])}</b>. Il doit être le même qu’à la banque ce jour-là.</p>
      <Message r={reponse} />
      <div className="row"><button disabled={occupe} onClick={ajouter}>Ajouter l’opération</button>
        <button className="go" disabled={occupe} onClick={() => lancer(() => passerReleve(compte.id), fermer)}>J’ai tout saisi</button></div>
    </div>
  )
}
