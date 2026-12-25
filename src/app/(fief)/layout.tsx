import { Menu } from '@/composants/menu'
import { entrer } from '@/lib/etat'

export default async function Cadre({ children }: { children: React.ReactNode }) {
  await entrer()
  return <><Menu /><main>{children}</main></>
}
