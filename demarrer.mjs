// Prépare puis lance Le Fief sur cet ordinateur. Sous Windows, double-cliquez sur demarrer.bat.
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const port = process.env.PORT ?? '3200', adresse = `http://127.0.0.1:${port}`
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }
const date = (f) => (fs.existsSync(f) ? fs.statSync(f).mtimeMs : 0)
const recent = (d) => Math.max(...fs.readdirSync(d, { withFileTypes: true }).map((e) => (e.isDirectory() ? recent(path.join(d, e.name)) : date(path.join(d, e.name)))), 0)
const npm = (commande, echec) => {
  if (spawnSync(`npm ${commande}`, { stdio: 'inherit', shell: true, env }).status !== 0) {
    console.error(`\n${echec}`)
    process.exit(1)
  }
}

if (Number(process.versions.node.split('.')[0]) < 22) {
  console.error(`Le Fief demande Node 22 ou plus récent. Version trouvée : ${process.versions.node}.`)
  process.exit(1)
}
if (date('node_modules/.package-lock.json') < date('package-lock.json')) {
  console.log('Première installation, comptez quelques minutes...')
  npm('ci --no-audit --no-fund', "L'installation a échoué.")
}
if (date('.next/BUILD_ID') < Math.max(recent('src'), date('package-lock.json'), date('next.config.ts'))) {
  console.log('Construction du Fief...')
  npm('run build', 'La construction a échoué.')
}

const donnees = process.env.FIEF_DONNEES ?? 'donnees', fichierCode = path.join(donnees, 'code-invitation.txt')
fs.mkdirSync(donnees, { recursive: true })
if (!process.env.CODE_INVITATION && !fs.existsSync(fichierCode)) fs.writeFileSync(fichierCode, randomBytes(4).toString('hex'), { mode: 0o600 })

if (await fetch(adresse, { redirect: 'manual' }).then(() => true, () => false)) {
  console.error(`\nLe Fief est peut-etre deja ouvert dans une autre fenetre : ${adresse}`)
  process.exit(1)
}
const serveur = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', port], { stdio: 'inherit', env })
serveur.on('exit', (code) => process.exit(code ?? 0))
for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 500))
  if (await fetch(adresse, { redirect: 'manual' }).then(() => true, () => false)) {
    console.log(`\n  Le Fief est ouvert : ${adresse}\n  Code d'invitation  : ${process.env.CODE_INVITATION ?? fs.readFileSync(fichierCode, 'utf8').trim()}\n\n  Gardez cette fenetre ouverte. Fermez-la pour arreter Le Fief.\n`)
    if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', adresse], { stdio: 'ignore' })
    break
  }
}
