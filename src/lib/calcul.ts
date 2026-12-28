// Règles de calcul du bilan. Aucune lecture en base ici : tout est testable à part.
/** « detaille » : les relevés de ce compte donnent toutes ses opérations. « saisi » : son nouveau solde, lu dans un relevé ou noté à la main. */
export type CompteCalcul = { id: number; detaille: boolean; avant: number; saisi: number | null }
export type OperationCalcul = { compteId: number; montant: number; categorieId: number | null; coffreId: number | null; versCompteId: number | null }
export type CoffreCalcul = { id: number; avant: number; pourcentage: number }

export type Resultat = {
  /** Ce qui reste à partager : recettes, moins dépenses, plus ou moins l'achat de la maison compté à part. */
  recettes: number; depenses: number; maison: number; reste: number; pourcentages: number
  parCategorie: Record<number, number>
  attendu: Record<number, number>; final: Record<number, number>
  parts: Record<number, number>; payeParCoffre: Record<number, number>; coffres: Record<number, number>
  enChemin: number; fortune: number; juste: boolean
}

export function calculer(e: {
  comptes: CompteCalcul[]; operations: OperationCalcul[]; coffres: CoffreCalcul[]
  revenus: number[]; maison: number | null; bourses: number; recolte: number; enCheminAvant: number
}): Resultat {
  const attendu: Record<number, number> = {}, final: Record<number, number> = {}, parCategorie: Record<number, number> = {}, paye: Record<number, number> = {}
  const detailles = new Set(e.comptes.filter((c) => c.detaille).map((c) => c.id))
  for (const c of e.comptes) attendu[c.id] = c.avant
  for (const c of e.coffres) paye[c.id] = 0
  let recettes = 0, depenses = 0, maison = 0, enChemin = e.enCheminAvant

  const compter = (categorie: number | null, montant: number) => {
    if (categorie !== null && categorie === e.maison) maison += montant
    else if (categorie === null ? montant > 0 : e.revenus.includes(categorie)) {
      recettes += montant
      if (categorie !== null) parCategorie[categorie] = (parCategorie[categorie] ?? 0) + montant
    } else {
      depenses -= montant
      if (categorie !== null) parCategorie[categorie] = (parCategorie[categorie] ?? 0) - montant
    }
  }

  for (const o of e.operations) {
    attendu[o.compteId] += o.montant
    if (o.versCompteId !== null) {
      // Entre deux comptes détaillés, l'autre relevé contient la contrepartie. Tant qu'elle manque, l'argent est « en chemin ».
      if (detailles.has(o.versCompteId)) enChemin -= o.montant
      else attendu[o.versCompteId] -= o.montant
    } else if (o.coffreId !== null) paye[o.coffreId] += o.montant
    else compter(o.categorieId, o.montant)
  }

  for (const c of e.comptes) {
    final[c.id] = c.saisi ?? attendu[c.id]
    const ecart = final[c.id] - attendu[c.id]
    if (ecart) compter(ecart < 0 ? e.bourses : e.recolte, ecart)
  }

  const reste = recettes - depenses + maison
  const pourcentages = e.coffres.reduce((s, c) => s + c.pourcentage, 0)
  const parts = partager(reste, e.coffres)
  const coffres: Record<number, number> = {}
  for (const c of e.coffres) coffres[c.id] = c.avant + paye[c.id] + parts[c.id]
  const somme = (r: Record<number, number>) => Object.values(r).reduce((a, b) => a + b, 0)
  const fortune = somme(final) + enChemin
  return { recettes, depenses, maison, reste, pourcentages, parCategorie, attendu, final, parts, payeParCoffre: paye, coffres, enChemin, fortune, juste: somme(coffres) === fortune }
}

/** Partage un montant selon des pourcentages. Les centimes d'arrondi vont à la plus grande part. */
export function partager(montant: number, coffres: { id: number; pourcentage: number }[]): Record<number, number> {
  const parts: Record<number, number> = {}
  for (const c of coffres) parts[c.id] = Math.round((montant * c.pourcentage) / 100)
  if (coffres.reduce((s, c) => s + c.pourcentage, 0) === 100) {
    const grand = coffres.reduce((m, c) => (c.pourcentage > m.pourcentage ? c : m))
    parts[grand.id] += montant - Object.values(parts).reduce((a, b) => a + b, 0)
  }
  return parts
}

export type Pret = { id: number; du: number; rang: number }

/** Les personnes dont c'est le tour : le plus petit numéro de tour où il reste une dette. */
export function tourActuel(preteurs: Pret[]): Pret[] {
  const restants = preteurs.filter((p) => p.du > 0)
  const rang = Math.min(...restants.map((p) => p.rang))
  return restants.filter((p) => p.rang === rang)
}

/** Partage un virement à parts égales entre les personnes du tour. Ce qui dépasse une dette passe aux autres, puis au tour suivant. */
export function verser(preteurs: Pret[], montant: number) {
  const etat = preteurs.map((p) => ({ ...p }))
  const recu = new Map<number, number>()
  for (let tour = tourActuel(etat); montant > 0 && tour.length; tour = tourActuel(etat)) {
    const part = Math.floor(montant / tour.length), centimes = montant % tour.length
    tour.forEach((p, i) => {
      const verse = Math.min(p.du, part + (i < centimes ? 1 : 0))
      p.du -= verse
      montant -= verse
      if (verse) recu.set(p.id, (recu.get(p.id) ?? 0) + verse)
    })
  }
  return { versements: [...recu].map(([id, montant]) => ({ id, montant })), apres: etat, surplus: montant }
}

/** Pour chaque personne : numéro du premier et du dernier mois de virement à venir (1 = le prochain). */
export function projeter(preteurs: Pret[], mensualite: number) {
  const calendrier: Record<number, { debut: number; fin: number }> = {}
  let etat = preteurs
  for (let mois = 1; mensualite > 0 && mois <= 1200 && etat.some((p) => p.du > 0); mois++) {
    const r = verser(etat, mensualite)
    for (const v of r.versements) calendrier[v.id] = { debut: calendrier[v.id]?.debut ?? mois, fin: mois }
    etat = r.apres
  }
  return calendrier
}
