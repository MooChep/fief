'use client'

import { useState } from 'react'
import { ajusterEcart, importerReleves } from '@/lib/actions'
import type { Compte, Conseil } from '@/lib/etat'
import { dateFr, euros, moisFr } from '@/lib/outils'
import { Message, useAction } from './base'
import { SaisieManuelle } from './saisie'

export const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`

/** Zone de dépôt : un ou plusieurs PDF, de toutes vos banques, dans n'importe quel ordre. */
export function Deposer({ titre, texte, occupe, envoyer, ok = false }: { titre: string; texte: string; occupe: boolean; envoyer: (f: File[]) => void; ok?: boolean }) {
  return (
    <label className={'drop' + (ok ? ' ok' : '') + (occupe ? ' occupe' : '')} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = [...e.dataTransfer.files]; if (f.length && !occupe) envoyer(f) }}>
      <input type="file" multiple disabled={occupe} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) envoyer(f) }} />
      <svg width="34" height="40" viewBox="0 0 34 40" aria-hidden style={{ flex: 'none' }}><path d="M3 2h20l8 8v28H3z" fill="#fbf1d3" stroke="#69552f" strokeWidth="2" /><path d="M9 16h16M9 22h16M9 28h10" stroke="#69552f" strokeWidth="2" /></svg>
      <span><b>{occupe ? 'Lecture en cours…' : titre}</b><br /><span className="soft">{texte}</span></span>
    </label>
  )
}

export const formulaire = (fichiers: File[]) => { const d = new FormData(); for (const f of fichiers) d.append('fichiers', f); return d }

export function DeposerReleves({ ok }: { ok?: boolean }) {
  const { occupe, reponse, lancer } = useAction()
  return <><Deposer titre="Déposer vos relevés PDF" texte="Tous ensemble, de toutes vos banques, dans n’importe quel ordre" ok={ok} occupe={occupe} envoyer={(f) => lancer(() => importerReleves(formulaire(f)))} /><Message r={reponse} /></>
}

/** Première étape du Conseil : ce que les relevés ont donné, mois par mois. */
export function Releves({ conseils }: { conseils: Conseil[] }) {
  const { reponse, lancer, occupe } = useAction()
  const [main, setMain] = useState<Compte | null>(null)
  const courants = conseils[0].comptes.filter((x) => x.type === 'courant'), complet = conseils.every((c) => courants.every((x) => c.releves.some((r) => r.compteId === x.id)))
  return <>
    <DeposerReleves ok={complet} />
    {conseils.map((c) => <div className="budget" key={c.bilan.id}><h3>{majuscule(moisFr(c.bilan.fin))}</h3><div className="list">{c.comptes.filter((x) => x.numero || x.type === 'courant').map((x) => {
      const r = c.releves.find((y) => y.compteId === x.id), ecart = r?.detail ? c.calcul.final[x.id] - c.calcul.attendu[x.id] : 0
      return <div key={x.id}><div className="row serre"><span><b>{x.nom}</b><br /><span className="soft">{!r ? (x.type === 'courant' ? <b className="neg">Relevé à déposer</b> : 'Absent de ce relevé, solde inchangé') : r.solde === null ? 'Saisi à la main'
        : r.detail ? `Du ${dateFr(r.du!)} au ${dateFr(r.au!)}, ${r.lues ? pluriel(r.lues, 'opération', 'opérations') : 'aucune opération'}` : `Solde au ${dateFr(r.au!)}, sans détail`}</span></span><b>{euros(c.calcul.final[x.id])}</b></div>
        {ecart !== 0 && <div className="forge"><p>Le relevé annonce {euros(c.calcul.final[x.id])}, mais les opérations donnent {euros(c.calcul.attendu[x.id])}. Une opération a peut-être été saisie deux fois à la main.</p>
          <div><button disabled={occupe} onClick={() => lancer(() => ajusterEcart(c.bilan.id, x.id))}>Ajouter l’écart de {euros(Math.abs(ecart))} comme opération</button></div></div>}</div>
    })}</div></div>)}
    <p className="soft">Chaque compte garde les dates de son relevé. Le Fief vérifie qu’il reprend juste après le précédent et que les totaux tombent juste.</p>
    {main ? <SaisieManuelle conseils={conseils} compte={main} fermer={() => setMain(null)} />
      : <details><summary>Un relevé illisible ou introuvable ?</summary><div className="forge"><p>Vous pouvez recopier les opérations à la main.</p><div className="row">{courants.map((x) => <button key={x.id} onClick={() => setMain(x)}>Saisir {x.nom} à la main</button>)}</div></div></details>}
    <Message r={reponse} /></>
}
