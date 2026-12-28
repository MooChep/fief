/** Une demande refusée, avec un message à montrer tel quel. */
export class Refus extends Error {}
export const refuser = (message: string): never => { throw new Refus(message) }
