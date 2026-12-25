import type { Metadata, Viewport } from 'next'
import '@fontsource/alegreya/latin-400.css'
import '@fontsource/alegreya/latin-500.css'
import '@fontsource/alegreya/latin-700.css'
import '@fontsource/pirata-one/latin-400.css'
import '@fontsource/uncial-antiqua/latin-400.css'
import './globals.css'
import { Plume } from '@/composants/dessins'

export const metadata: Metadata = { title: { default: 'Le Fief', template: '%s, Le Fief' }, robots: { index: false, follow: false } }
export const viewport: Viewport = { themeColor: '#1d3f86' }

export default function Racine({ children }: { children: React.ReactNode }) {
  return <html lang="fr"><body><Plume />{children}</body></html>
}
