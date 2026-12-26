import { archives } from '@/lib/archives'
import { exiger } from '@/lib/auth'
import { bd } from '@/lib/bd'
import { aujourdhui } from '@/lib/outils'

export async function GET() {
  await exiger()
  return new Response(new Uint8Array(archives(bd())), {
    headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="archives-du-fief-${aujourdhui()}.zip"`, 'Cache-Control': 'no-store' },
  })
}
