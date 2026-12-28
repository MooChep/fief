/** Les références des virements encombrent la lecture. */
export const lisible = (s: string) => s.replace(/ COMPTE FR\d\S+( DEFAULT)?/, '').replace(/ DEFAULT$/, '')
