import {
  BarChart3,
  Building2,
  CalendarDays,
  Crown,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Lightbulb,
  type LucideIcon,
  Package,
  Settings,
  Wallet,
} from 'lucide-react'

export interface NavItem {
  label: string
  path: string
  icon: LucideIcon
  mobilePrimary?: boolean
  stage?: number
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: 'Dashboard',
    path: '/',
    icon: LayoutDashboard,
    mobilePrimary: true,
    stage: 1,
  },
  {
    label: 'Marcas',
    path: '/marcas',
    icon: Building2,
    mobilePrimary: true,
    stage: 1,
  },
  {
    label: 'Campanhas',
    path: '/campanhas',
    icon: FolderKanban,
    mobilePrimary: true,
    stage: 2,
  },
  {
    label: 'Agenda',
    path: '/agenda',
    icon: CalendarDays,
    mobilePrimary: true,
    stage: 3,
  },
  {
    label: 'Financeiro',
    path: '/financeiro',
    icon: Wallet,
    stage: 4,
  },
  {
    label: 'Produtos recebidos',
    path: '/produtos',
    icon: Package,
    stage: 5,
  },
  {
    label: 'Ideias e roteiros',
    path: '/ideias',
    icon: Lightbulb,
    stage: 5,
  },
  {
    label: 'Contratos e documentos',
    path: '/contratos',
    icon: FileText,
    stage: 5,
  },
  {
    label: 'Relatórios',
    path: '/relatorios',
    icon: BarChart3,
    stage: 6,
  },
  {
    label: 'Meu plano',
    path: '/meu-plano',
    icon: Crown,
    stage: 6,
  },
  {
    label: 'Configurações',
    path: '/configuracoes',
    icon: Settings,
    stage: 1,
  },
]

export function resolvePageTitle(pathname: string): string {
  if (pathname === '/') return 'Dashboard'
  if (pathname.startsWith('/marcas/')) return 'Detalhes da marca'
  if (pathname.startsWith('/campanhas/')) return 'Detalhes da campanha'
  if (pathname.startsWith('/meu-plano')) return 'Meu plano'
  if (pathname.startsWith('/planos')) return 'Planos e preços'
  const match = NAV_ITEMS.find(
    (item) => item.path !== '/' && pathname.startsWith(item.path)
  )
  return match?.label ?? 'CREORA'
}
