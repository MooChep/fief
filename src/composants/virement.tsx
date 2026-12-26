'use client'

import { useState } from 'react'
import { virerCoffre } from '@/lib/actions'
import type { Coffre, Mouvement } from '@/lib/etat'
import { dateFr, euros } from '@/lib/outils'
import { Euros, Message, Montant, useAction } from './base'

export function VirementCoffres({ coffres, mouvements }: { coffres: Coffre[]; mouvements: Mouvement[] }) {
  const { occupe, reponse, lancer, effacer } = useAction()
  const [v, setV] = useState<{ de: number; vers: number; montant: number } | null>(null)
  const source = v && coffres.find((c) => c.id === v.de)
  const souci = !v ? '' : !source || v.de === v.vers ? 'Choisissez deux coffres différents.' : v.montant > source.solde ? `${source.nom} ne contient que ${euros(source.solde)}.` : ''
  const options = coffres.map((c) => <option key={c.id} value={c.id}>{c.nom} ({euros(c.solde)})</option>)
  if (coffres.length < 2 && !mouvements.length) return null
  return <>
    {v ? <div className={'forge' + (occupe ? ' occupe' : '')}><h3>Virement entre coffres</h3><p className="soft">Aucun argent ne bouge à la banque : seule la répartition change.</p>
      <label className="champ">Prendre dans<select value={v.de} onChange={(e) => setV({ ...v, de: Number(e.target.value) })}>{options}</select></label>
      <label className="champ">Mettre dans<select value={v.vers} onChange={(e) => setV({ ...v, vers: Number(e.target.value) })}>{options}</select></label>
      <div className="row gauche"><label className="row gauche">Montant en €<Montant valeur={v.montant || null} change={(n) => setV((x) => x && { ...x, montant: Math.max(0, n) })} /></label>
        <button disabled={!source || source.solde <= 0} onClick={() => source && setV({ ...v, montant: source.solde })}>Tout prendre</button></div>
      {souci && <p className="erreur">{souci}</p>}
      <div className="row"><button onClick={() => setV(null)}>Annuler</button><button className="go" disabled={occupe || !!souci || v.montant <= 0} onClick={() => lancer(() => virerCoffre(v.de, v.vers, v.montant), () => setV(null))}>Transférer</button></div></div>
      : coffres.length > 1 && <div><button onClick={() => { effacer(); setV({ de: coffres[0].id, vers: coffres[1].id, montant: 0 }) }}>Virement entre coffres</button></div>}
    <Message r={reponse} />
    {mouvements.length > 0 && <details><summary>Derniers virements ({mouvements.length})</summary><div className="list">{mouvements.map((m) => <div className="row" key={m.id}><span>{m.de} vers {m.vers}<br /><span className="soft">{dateFr(m.date, true)}</span></span><Euros n={m.montant} /></div>)}</div></details>}
  </>
}
