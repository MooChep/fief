import type { NextConfig } from 'next'

const config: NextConfig = {
  output: process.env.POUR_DOCKER ? 'standalone' : undefined,
  serverExternalPackages: ['better-sqlite3', 'pdfjs-dist'],
  experimental: { serverActions: { bodySizeLimit: '30mb' } },
  // Chargé par pdfjs-dist au moment de lire un PDF : la copie pour Docker ne le voit pas toute seule.
  outputFileTracingIncludes: { '/*': ['./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs'] },
  poweredByHeader: false,
}

export default config
