import {
  Bell,
  Building2,
  CheckCheck,
  ChevronDown,
  Crown,
  FolderKanban,
  LogOut,
  Package,
  Search,
  Settings,
  X,
} from 'lucide-react'
import * as React from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { NAV_ITEMS, resolvePageTitle } from '@/config/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { useSubscription } from '@/contexts/SubscriptionContext'
import { formatDateTime, getInitials } from '@/lib/formatters'
import { listBrands } from '@/services/brandService'
import { type CampaignWithStats, listCampaigns } from '@/services/campaignService'
import {
  listNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '@/services/dashboardService'
import { syncAutomatedNotifications } from '@/services/notificationsService'
import { listProducts } from '@/services/productsService'
import {
  type AppNotification,
  BRAND_STATUS_CONFIG,
  type Brand,
  CAMPAIGN_STATUS_LABELS,
  type Product,
} from '@/types/database'

export function Header() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, profile, signOut } = useAuth()
  const { effectivePlanName, subscription, trialDaysRemaining } =
    useSubscription()
  const pageTitle = resolvePageTitle(location.pathname)

  // Busca global real
  const [searchTerm, setSearchTerm] = React.useState('')
  const [searchOpen, setSearchOpen] = React.useState(false)
  const [brandResults, setBrandResults] = React.useState<Brand[]>([])
  const [campaignResults, setCampaignResults] = React.useState<CampaignWithStats[]>([])
  const [productResults, setProductResults] = React.useState<Product[]>([])
  const [isSearching, setIsSearching] = React.useState(false)
  const searchContainerRef = React.useRef<HTMLDivElement>(null)

  // Notificações persistidas e deduplicadas
  const [notifOpen, setNotifOpen] = React.useState(false)
  const [notifications, setNotifications] = React.useState<AppNotification[]>([])
  const notifRef = React.useRef<HTMLDivElement>(null)

  // Menu de perfil
  const [profileMenuOpen, setProfileMenuOpen] = React.useState(false)
  const profileRef = React.useRef<HTMLDivElement>(null)

  const loadHeaderAlerts = React.useCallback(async () => {
    if (!user) return
    try {
      if (profile?.notification_preferences) {
        await syncAutomatedNotifications({
          userId: user.id,
          preferences: profile.notification_preferences,
        })
      }
      const dbNotifs = await listNotifications()
      setNotifications(dbNotifs)
    } catch {
      // Silencia falha transitória de rede no cabeçalho
    }
  }, [user, profile?.notification_preferences])

  React.useEffect(() => {
    void loadHeaderAlerts()
  }, [loadHeaderAlerts, location.pathname])

  // Fecha popovers ao clicar fora
  React.useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false)
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false)
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  // Busca reativa em marcas, campanhas e produtos no banco
  React.useEffect(() => {
    const q = searchTerm.trim()
    if (!q) {
      setBrandResults([])
      setCampaignResults([])
      setProductResults([])
      return
    }
    const lowerQ = q.toLowerCase()
    let active = true
    setIsSearching(true)
    const timer = setTimeout(async () => {
      try {
        const [brandsRes, campsRes, prodsRes] = await Promise.all([
          listBrands({ search: q }),
          listCampaigns(),
          listProducts(),
        ])
        if (!active) return
        setBrandResults(brandsRes.slice(0, 4))
        setCampaignResults(
          campsRes
            .filter((c) =>
              `${c.name} ${c.brands?.name ?? ''}`.toLowerCase().includes(lowerQ)
            )
            .slice(0, 4)
        )
        setProductResults(
          prodsRes
            .filter((p) =>
              `${p.name} ${p.brands?.name ?? ''}`.toLowerCase().includes(lowerQ)
            )
            .slice(0, 4)
        )
      } catch {
        if (active) {
          setBrandResults([])
          setCampaignResults([])
          setProductResults([])
        }
      } finally {
        if (active) setIsSearching(false)
      }
    }, 220)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [searchTerm])

  const matchingNavItems = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return []
    return NAV_ITEMS.filter((item) => item.label.toLowerCase().includes(q))
  }, [searchTerm])

  const unreadDbCount = notifications.filter((n) => !n.is_read).length
  const totalBadgeCount = unreadDbCount

  const handleMarkAllRead = async () => {
    if (!user || unreadDbCount === 0) return
    try {
      await markAllNotificationsAsRead(user.id)
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })))
      toast.success('Notificações marcadas como lidas.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar notificações.')
    }
  }

  const handleNotificationClick = async (n: AppNotification) => {
    if (!n.is_read) {
      try {
        await markNotificationAsRead(n.id)
        setNotifications((prev) =>
          prev.map((item) => (item.id === n.id ? { ...item, is_read: true } : item))
        )
      } catch {
        // continua navegação mesmo se falhar leitura
      }
    }
    setNotifOpen(false)
    if (n.action_url) navigate(n.action_url)
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-creora-border bg-white/90 px-5 backdrop-blur-md sm:px-8 lg:px-10">
      {/* Nome da Página */}
      <div className="min-w-0">
        <h1 className="truncate font-heading text-lg font-semibold text-creora-text sm:text-xl">
          {pageTitle}
        </h1>
      </div>

      {/* Ações Direitas: Busca, Notificações, Perfil */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Busca Global */}
        <div ref={searchContainerRef} className="relative w-40 sm:w-64 md:w-72">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-creora-muted" />
            <input
              type="search"
              value={searchTerm}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setSearchOpen(true)
              }}
              placeholder="Buscar marcas ou áreas..."
              aria-label="Buscar marcas ou páginas"
              className="h-9 w-full rounded-xl border border-creora-border bg-creora-bg/80 pl-9 pr-8 text-xs sm:text-sm text-creora-text placeholder:text-creora-muted focus:border-creora-purple focus:bg-white focus:outline-none focus:ring-2 focus:ring-creora-purple/20 transition-all"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('')
                  setBrandResults([])
                  setCampaignResults([])
                  setProductResults([])
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-creora-muted hover:text-creora-text cursor-pointer"
                aria-label="Limpar busca"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {searchOpen && searchTerm.trim().length > 0 && (
            <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl border border-creora-border bg-white p-2 shadow-lg z-50 max-h-96 overflow-y-auto">
              {isSearching ? (
                <p className="px-3 py-4 text-center text-xs text-creora-muted">
                  Buscando...
                </p>
              ) : brandResults.length === 0 &&
                campaignResults.length === 0 &&
                productResults.length === 0 &&
                matchingNavItems.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-creora-muted">
                  Nenhum resultado encontrado para "{searchTerm}".
                </p>
              ) : (
                <div className="space-y-2">
                  {brandResults.length > 0 && (
                    <div>
                      <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-creora-muted">
                        Marcas
                      </p>
                      {brandResults.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false)
                            setSearchTerm('')
                            navigate(`/marcas/${b.id}`)
                          }}
                          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm hover:bg-creora-bg cursor-pointer"
                        >
                          <span className="flex items-center gap-2 truncate font-medium text-creora-text">
                            <Building2 className="h-3.5 w-3.5 shrink-0 text-creora-purple" />
                            <span className="truncate">{b.name}</span>
                          </span>
                          <span className="text-[11px] text-creora-muted">
                            {BRAND_STATUS_CONFIG[b.status].label}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {campaignResults.length > 0 && (
                    <div>
                      <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-creora-muted">
                        Campanhas
                      </p>
                      {campaignResults.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false)
                            setSearchTerm('')
                            navigate(`/campanhas/${c.id}`)
                          }}
                          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm hover:bg-creora-bg cursor-pointer"
                        >
                          <span className="flex items-center gap-2 truncate font-medium text-creora-text">
                            <FolderKanban className="h-3.5 w-3.5 shrink-0 text-creora-purple" />
                            <span className="truncate">{c.name}</span>
                          </span>
                          <span className="text-[11px] text-creora-muted shrink-0 ml-2">
                            {CAMPAIGN_STATUS_LABELS[c.status]}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {productResults.length > 0 && (
                    <div>
                      <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-creora-muted">
                        Produtos
                      </p>
                      {productResults.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false)
                            setSearchTerm('')
                            navigate('/produtos')
                          }}
                          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm hover:bg-creora-bg cursor-pointer"
                        >
                          <span className="flex items-center gap-2 truncate font-medium text-creora-text">
                            <Package className="h-3.5 w-3.5 shrink-0 text-creora-purple" />
                            <span className="truncate">{p.name}</span>
                          </span>
                          <span className="text-[11px] text-creora-muted shrink-0 ml-2">
                            {p.brands?.name ?? ''}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {matchingNavItems.length > 0 && (
                    <div>
                      <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-creora-muted">
                        Navegação
                      </p>
                      {matchingNavItems.map((nav) => (
                        <button
                          key={nav.path}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false)
                            setSearchTerm('')
                            navigate(nav.path)
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm text-creora-text hover:bg-creora-bg cursor-pointer"
                        >
                          <nav.icon className="h-3.5 w-3.5 text-creora-purple" />
                          <span>{nav.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sino de Notificações */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Notificações"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-creora-border bg-white text-creora-text transition-colors hover:bg-creora-bg cursor-pointer"
          >
            <Bell className="h-4 w-4 stroke-[1.8]" />
            {totalBadgeCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-creora-purple px-1 text-[10px] font-semibold text-white">
                {totalBadgeCount > 9 ? '9+' : totalBadgeCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-creora-border bg-white shadow-xl z-50 overflow-hidden">
              <div className="flex items-center justify-between border-b border-creora-border px-4 py-3">
                <span className="font-heading text-sm font-semibold text-creora-text">
                  Notificações e alertas
                </span>
                {unreadDbCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 text-xs font-medium text-creora-purple hover:underline cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Marcar lidas
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-creora-border">
                {notifications.length === 0 ? (
                  <div className="px-5 py-8 text-center">
                    <p className="text-sm font-medium text-creora-text">
                      Tudo em dia por aqui
                    </p>
                    <p className="mt-1 text-xs text-creora-muted">
                      Você receberá avisos de gravações, prazos, contratos e pagamentos neste painel.
                    </p>
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => void handleNotificationClick(n)}
                      className={`flex w-full flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-creora-bg cursor-pointer ${
                        !n.is_read ? 'bg-creora-lilac-light/25' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-creora-text">
                          {n.title}
                        </span>
                        {!n.is_read && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-creora-purple" />
                        )}
                      </div>
                      <span className="text-xs text-creora-muted">
                        {n.message}
                      </span>
                      <span className="pt-0.5 text-[10px] text-creora-muted">
                        {formatDateTime(n.created_at)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Perfil da Usuária */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => setProfileMenuOpen((prev) => !prev)}
            className="flex items-center gap-2 rounded-xl border border-creora-border bg-white p-1 pr-2.5 transition-colors hover:bg-creora-bg cursor-pointer"
          >
            <div className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-lg bg-creora-lilac-light text-xs font-heading font-semibold text-creora-purple">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name}
                  className="h-full w-full object-cover"
                />
              ) : (
                getInitials(profile?.full_name || user?.email)
              )}
            </div>
            <span className="hidden max-w-[120px] truncate text-xs font-medium text-creora-text md:inline">
              {profile?.full_name || user?.email?.split('@')[0] || 'Criadora'}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-creora-muted" />
          </button>

          {profileMenuOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-creora-border bg-white p-1.5 shadow-xl z-50">
              <div className="border-b border-creora-border px-3 py-2">
                <p className="truncate text-xs font-semibold text-creora-text">
                  {profile?.full_name || 'Criadora UGC'}
                </p>
                <p className="truncate text-[11px] text-creora-muted">
                  {profile?.email || user?.email}
                </p>
              </div>

              <Link
                to="/meu-plano"
                onClick={() => setProfileMenuOpen(false)}
                className="mt-1 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium text-creora-text hover:bg-creora-bg"
              >
                <span className="flex items-center gap-2">
                  <Crown className="h-3.5 w-3.5 text-creora-purple" />
                  Meu plano
                </span>
                <span className="rounded-full bg-creora-lilac-light px-2 py-0.5 text-[10px] font-semibold text-creora-purple">
                  {subscription?.status === 'trialing'
                    ? `Teste ${trialDaysRemaining}d`
                    : effectivePlanName}
                </span>
              </Link>

              <Link
                to="/configuracoes"
                onClick={() => setProfileMenuOpen(false)}
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-creora-text hover:bg-creora-bg"
              >
                <Settings className="h-3.5 w-3.5 text-creora-muted" />
                Meu perfil e preferências
              </Link>

              <button
                type="button"
                onClick={async () => {
                  setProfileMenuOpen(false)
                  await signOut()
                  toast.success('Você saiu da sua conta.')
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-status-danger-text hover:bg-status-danger-bg/60 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sair da conta
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
