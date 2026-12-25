import type { NextConfig } from 'next'

const config: NextConfig = {
  output: process.env.POUR_DOCKER ? 'standalone' : undefined,
  serverExternalPackages: ['better-sqlite3'],
  experimental: { serverActions: { bodySizeLimit: '6mb' } },
  poweredByHeader: false,
}

export default config
