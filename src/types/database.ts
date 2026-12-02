export interface NotificationPreferences {
  upcoming_recordings: boolean
  upcoming_deliveries: boolean
  overdue_payments: boolean
  products_without_recording: boolean
  expiring_contracts: boolean
  pending_approvals: boolean
}

export interface Profile {
  id: string
  full_name: string
  email: string
  avatar_url: string | null
  onboarding_completed: boolean
  notification_preferences: NotificationPreferences
  created_at: string
  updated_at: string
}

export type BrandStatus =
  | 'prospecting'
  | 'first_contact'
  | 'negotiation'
  | 'active'
  | 'paused'
  | 'ended'

export interface Brand {
  id: string
  user_id: string
  name: string
  logo_url: string | null
  segment: string | null
  website: string | null
  instagram: string | null
  contact_name: string | null
  contact_email: string | null
  contact_phone: string | null
  first_contact_date: string | null
  status: BrandStatus
  notes: string | null
  relationship_notes: string | null
  created_at: string
  updated_at: string
}

export const BRAND_STATUS_CONFIG: Record<
  BrandStatus,
  {
    label: string
    badgeVariant: 'default' | 'purple' | 'success' | 'warning' | 'danger' | 'info' | 'muted'
  }
> = {
  prospecting: { label: 'Prospecção', badgeVariant: 'info' },
  first_contact: { label: 'Primeiro contato', badgeVariant: 'purple' },
  negotiation: { label: 'Negociação', badgeVariant: 'warning' },
  active: { label: 'Ativa', badgeVariant: 'success' },
  paused: { label: 'Pausada', badgeVariant: 'muted' },
  ended: { label: 'Encerrada', badgeVariant: 'danger' },
}

export type PartnershipType = 'paid' | 'barter' | 'hybrid' | 'affiliate'

export type CampaignStatus =
  | 'planning'
  | 'awaiting_product'
  | 'in_production'
  | 'recording'
  | 'editing'
  | 'sent_for_approval'
  | 'awaiting_adjustments'
  | 'approved'
  | 'delivered'
  | 'cancelled'

export interface Campaign {
  id: string
  user_id: string
  brand_id: string
  name: string
  partnership_type: PartnershipType
  start_date: string | null
  due_date: string | null
  agreed_amount: number
  barter_value: number
  briefing: string | null
  contract_id: string | null
  notes: string | null
  status: CampaignStatus
  created_at: string
  updated_at: string
  brands?: Pick<Brand, 'id' | 'name' | 'logo_url'> | null
}

export const CAMPAIGN_STATUS_LABELS: Record<CampaignStatus, string> = {
  planning: 'Planejamento',
  awaiting_product: 'Aguardando produto',
  in_production: 'Em produção',
  recording: 'Em gravação',
  editing: 'Em edição',
  sent_for_approval: 'Enviada para aprovação',
  awaiting_adjustments: 'Aguardando ajustes',
  approved: 'Aprovada',
  delivered: 'Entregue',
  cancelled: 'Cancelada',
}

export const PARTNERSHIP_LABELS: Record<PartnershipType, string> = {
  paid: 'Paga',
  barter: 'Permuta',
  hybrid: 'Híbrida',
  affiliate: 'Afiliada',
}

export type DeliverableStatus =
  | 'pending'
  | 'recording'
  | 'editing'
  | 'sent_for_approval'
  | 'awaiting_adjustments'
  | 'approved'
  | 'published'

export const DELIVERABLE_STATUS_LABELS: Record<DeliverableStatus, string> = {
  pending: 'Pendente',
  recording: 'Em gravação',
  editing: 'Em edição',
  sent_for_approval: 'Enviado para aprovação',
  awaiting_adjustments: 'Aguardando ajustes',
  approved: 'Aprovado',
  published: 'Publicado',
}

export type BadgeTone = 'default' | 'purple' | 'success' | 'warning' | 'danger' | 'info' | 'muted'

export const DELIVERABLE_STATUS_TONE: Record<DeliverableStatus, BadgeTone> = {
  pending: 'muted',
  recording: 'info',
  editing: 'info',
  sent_for_approval: 'warning',
  awaiting_adjustments: 'danger',
  approved: 'success',
  published: 'success',
}

export const CAMPAIGN_STATUS_TONE: Record<CampaignStatus, BadgeTone> = {
  planning: 'muted',
  awaiting_product: 'warning',
  in_production: 'info',
  recording: 'info',
  editing: 'info',
  sent_for_approval: 'warning',
  awaiting_adjustments: 'danger',
  approved: 'success',
  delivered: 'success',
  cancelled: 'muted',
}

export interface Deliverable {
  id: string
  user_id: string
  campaign_id: string
  title: string
  format: string
  quantity: number
  recording_date: string | null
  editing_date: string | null
  submission_date: string | null
  publish_date: string | null
  status: DeliverableStatus
  content_url: string | null
  brand_feedback: string | null
  created_at: string
  updated_at: string
  campaigns?: { id: string; name: string; brands?: { name: string } | null } | null
}

export type CalendarEventType =
  | 'recording'
  | 'editing'
  | 'planning'
  | 'meeting'
  | 'product_receipt'
  | 'approval'
  | 'delivery'
  | 'publication'
  | 'personal'

export type CalendarEventStatus = 'scheduled' | 'completed' | 'cancelled'

export interface CalendarEvent {
  id: string
  user_id: string
  brand_id: string | null
  campaign_id: string | null
  deliverable_id: string | null
  title: string
  event_type: CalendarEventType
  event_date: string
  start_time: string | null
  end_time: string | null
  location: string | null
  description: string | null
  reminder_minutes: number | null
  status: CalendarEventStatus
  source_key?: string | null
  created_at: string
  updated_at: string
  brands?: { id: string; name: string } | null
  campaigns?: { id: string; name: string } | null
}

export const EVENT_TYPE_LABELS: Record<CalendarEventType, string> = {
  recording: 'Gravação',
  editing: 'Edição',
  planning: 'Planejamento',
  meeting: 'Reunião com marca',
  product_receipt: 'Recebimento de produtos',
  approval: 'Aprovação',
  delivery: 'Entrega',
  publication: 'Publicação',
  personal: 'Compromisso pessoal',
}

export const EVENT_TYPE_TONE: Record<CalendarEventType, BadgeTone> = {
  recording: 'purple',
  editing: 'info',
  planning: 'default',
  meeting: 'info',
  product_receipt: 'warning',
  approval: 'warning',
  delivery: 'danger',
  publication: 'success',
  personal: 'muted',
}

export const EVENT_STATUS_LABELS: Record<CalendarEventStatus, string> = {
  scheduled: 'Agendado',
  completed: 'Concluído',
  cancelled: 'Cancelado',
}

export const EVENT_STATUS_TONE: Record<CalendarEventStatus, BadgeTone> = {
  scheduled: 'info',
  completed: 'success',
  cancelled: 'muted',
}

export const REMINDER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Sem lembrete' },
  { value: '0', label: 'No horário do evento' },
  { value: '15', label: '15 minutos antes' },
  { value: '30', label: '30 minutos antes' },
  { value: '60', label: '1 hora antes' },
  { value: '120', label: '2 horas antes' },
  { value: '1440', label: '1 dia antes' },
]

export type TaskPriority = 'low' | 'medium' | 'high'
export type TaskStatus = 'pending' | 'in_progress' | 'completed'

export interface TaskItem {
  id: string
  user_id: string
  brand_id: string | null
  campaign_id: string | null
  title: string
  description: string | null
  due_date: string | null
  priority: TaskPriority
  status: TaskStatus
  created_at: string
  updated_at: string
  brands?: { id: string; name: string } | null
  campaigns?: { id: string; name: string } | null
}

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
}

export const TASK_PRIORITY_TONE: Record<TaskPriority, BadgeTone> = {
  low: 'muted',
  medium: 'warning',
  high: 'danger',
}

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  pending: 'Pendente',
  in_progress: 'Em andamento',
  completed: 'Concluída',
}

export const TASK_STATUS_TONE: Record<TaskStatus, BadgeTone> = {
  pending: 'warning',
  in_progress: 'info',
  completed: 'success',
}

export type PaymentCategory =
  | 'paid_campaign'
  | 'advance'
  | 'affiliate'
  | 'commission'
  | 'other'

export type PaymentStatus = 'pending' | 'partially_received' | 'received' | 'overdue'

export interface Payment {
  id: string
  user_id: string
  brand_id: string | null
  campaign_id: string | null
  category: PaymentCategory
  description: string
  amount: number
  amount_received: number
  expected_date: string
  received_date: string | null
  payment_method: string | null
  installment_number: number | null
  total_installments: number | null
  status: PaymentStatus
  notes: string | null
  created_at: string
  updated_at: string
  brands?: { id: string; name: string } | null
  campaigns?: { id: string; name: string; partnership_type?: PartnershipType } | null
}

export const PAYMENT_CATEGORY_LABELS: Record<PaymentCategory, string> = {
  paid_campaign: 'Campanha paga',
  advance: 'Sinal / Adiantamento',
  affiliate: 'Afiliada',
  commission: 'Comissão',
  other: 'Outras receitas',
}

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Pendente',
  partially_received: 'Parcialmente recebido',
  received: 'Recebido',
  overdue: 'Atrasado',
}

export const PAYMENT_STATUS_TONE: Record<PaymentStatus, BadgeTone> = {
  pending: 'warning',
  partially_received: 'info',
  received: 'success',
  overdue: 'danger',
}

export interface PaymentTransaction {
  id: string
  user_id: string
  payment_id: string
  amount: number
  paid_at: string
  payment_method: string | null
  notes: string | null
  created_at: string
}

export type ExpenseCategory =
  | 'equipment'
  | 'software'
  | 'transport'
  | 'lighting'
  | 'materials'
  | 'scenery'
  | 'accessories'
  | 'other'

export interface Expense {
  id: string
  user_id: string
  category: ExpenseCategory
  description: string
  amount: number
  expense_date: string
  payment_method: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  equipment: 'Equipamentos',
  software: 'Aplicativos e assinaturas',
  transport: 'Transporte',
  lighting: 'Iluminação',
  materials: 'Materiais',
  scenery: 'Cenários',
  accessories: 'Acessórios',
  other: 'Outras despesas',
}

export type ProductStatus =
  | 'awaiting_shipment'
  | 'shipped'
  | 'received'
  | 'pending_content'
  | 'content_produced'
  | 'finished'

export interface Product {
  id: string
  user_id: string
  brand_id: string
  campaign_id: string | null
  name: string
  photo_url: string | null
  estimated_value: number
  shipped_date: string | null
  received_date: string | null
  tracking_code: string | null
  content_due_date: string | null
  status: ProductStatus
  notes: string | null
  created_at: string
  updated_at: string
  brands?: { id: string; name: string } | null
  campaigns?: { id: string; name: string } | null
}

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  awaiting_shipment: 'Aguardando envio',
  shipped: 'Enviado',
  received: 'Recebido',
  pending_content: 'Conteúdo pendente',
  content_produced: 'Conteúdo produzido',
  finished: 'Finalizado',
}

export const PRODUCT_STATUS_TONE: Record<ProductStatus, BadgeTone> = {
  awaiting_shipment: 'muted',
  shipped: 'info',
  received: 'purple',
  pending_content: 'warning',
  content_produced: 'info',
  finished: 'success',
}

export type IdeaStatus = 'draft' | 'ready' | 'converted_to_script' | 'archived'

export interface Idea {
  id: string
  user_id: string
  brand_id: string | null
  campaign_id: string | null
  title: string
  category: string | null
  description: string | null
  reference_text: string | null
  reference_url: string | null
  image_url: string | null
  status: IdeaStatus
  created_at: string
  updated_at: string
  brands?: { id: string; name: string } | null
  campaigns?: { id: string; name: string } | null
}

export const IDEA_STATUS_LABELS: Record<IdeaStatus, string> = {
  draft: 'Rascunho',
  ready: 'Pronta para roteiro',
  converted_to_script: 'Convertida em roteiro',
  archived: 'Arquivada',
}

export const IDEA_STATUS_TONE: Record<IdeaStatus, BadgeTone> = {
  draft: 'muted',
  ready: 'purple',
  converted_to_script: 'success',
  archived: 'default',
}

export type ScriptStatus = 'draft' | 'approved' | 'recorded'

export interface Script {
  id: string
  user_id: string
  idea_id: string | null
  brand_id: string | null
  campaign_id: string | null
  title: string
  hook: string | null
  body: string | null
  product_benefits: string | null
  cta: string | null
  caption: string | null
  hashtags: string | null
  notes: string | null
  status: ScriptStatus
  created_at: string
  updated_at: string
  brands?: { id: string; name: string } | null
  campaigns?: { id: string; name: string } | null
  ideas?: { id: string; title: string } | null
}

export const SCRIPT_STATUS_LABELS: Record<ScriptStatus, string> = {
  draft: 'Rascunho',
  approved: 'Aprovado',
  recorded: 'Gravado',
}

export const SCRIPT_STATUS_TONE: Record<ScriptStatus, BadgeTone> = {
  draft: 'warning',
  approved: 'info',
  recorded: 'success',
}

export type ContractStatus = 'draft' | 'active' | 'expired' | 'cancelled'

export interface Contract {
  id: string
  user_id: string
  brand_id: string
  campaign_id: string | null
  title: string
  start_date: string | null
  end_date: string | null
  image_rights_end_date: string | null
  has_exclusivity: boolean
  exclusivity_details: string | null
  max_revisions: number
  notes: string | null
  status: ContractStatus
  created_at: string
  updated_at: string
  brands?: { id: string; name: string } | null
  campaigns?: { id: string; name: string } | null
}

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  draft: 'Rascunho',
  active: 'Ativo',
  expired: 'Vencido',
  cancelled: 'Cancelado',
}

export const CONTRACT_STATUS_TONE: Record<ContractStatus, BadgeTone> = {
  draft: 'muted',
  active: 'success',
  expired: 'danger',
  cancelled: 'default',
}

export type AttachmentType =
  | 'contract'
  | 'briefing'
  | 'reference'
  | 'receipt'
  | 'campaign_file'

export interface Attachment {
  id: string
  user_id: string
  brand_id: string | null
  campaign_id: string | null
  contract_id: string | null
  attachment_type: AttachmentType
  file_name: string
  file_path: string
  file_size: number | null
  mime_type: string | null
  created_at: string
  brands?: { id: string; name: string } | null
  campaigns?: { id: string; name: string } | null
  contracts?: { id: string; title: string } | null
}

export const ATTACHMENT_TYPE_LABELS: Record<AttachmentType, string> = {
  contract: 'Contrato',
  briefing: 'Briefing',
  reference: 'Referência',
  receipt: 'Comprovante',
  campaign_file: 'Arquivo de campanha',
}

export interface AppNotification {
  id: string
  user_id: string
  type: string
  title: string
  message: string
  action_url: string | null
  dedupe_key: string
  is_read: boolean
  read_at: string | null
  created_at: string
}

// ============================================================================
// PLANOS E ASSINATURAS
// ============================================================================

export type PlanSlug = 'free' | 'creator' | 'creator_pro'

export type SubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'canceled'
  | 'expired'

export type BillingCycle = 'monthly' | 'annual'

export type PaymentProvider = 'mercadopago' | 'asaas' | 'stripe'

export interface PlanLimits {
  max_brands: number | null
  max_active_campaigns: number | null
  max_deliverables_per_campaign: number | null
  agenda_full: boolean
  finance_full: boolean
  barter_management: boolean
  products: boolean
  ideas_scripts: boolean
  dashboard_full: boolean
  reports_basic: boolean
  kanban: boolean
  reports_advanced: boolean
  contracts: boolean
  image_rights: boolean
  export_reports: boolean
  advanced_notifications: boolean
  advanced_analytics: boolean
}

export type PlanFeatureKey = keyof Omit<
  PlanLimits,
  'max_brands' | 'max_active_campaigns' | 'max_deliverables_per_campaign'
>

export interface SubscriptionPlan {
  id: string
  name: string
  slug: PlanSlug
  description: string
  monthly_price: number
  annual_price: number | null
  features: string[]
  limits: PlanLimits
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface UserSubscription {
  id: string
  user_id: string
  plan_id: string
  scheduled_plan_id: string | null
  status: SubscriptionStatus
  billing_cycle: BillingCycle
  started_at: string
  current_period_start: string
  current_period_end: string | null
  cancel_at_period_end: boolean
  canceled_at: string | null
  trial_ends_at: string | null
  payment_provider: PaymentProvider | null
  provider_customer_id: string | null
  provider_subscription_id: string | null
  created_at: string
  updated_at: string
  plan?: SubscriptionPlan | null
  scheduled_plan?: SubscriptionPlan | null
}

export interface SubscriptionPayment {
  id: string
  user_id: string
  subscription_id: string
  amount: number
  status: 'pending' | 'paid' | 'failed' | 'refunded' | 'canceled'
  payment_method: string | null
  payment_provider: PaymentProvider | null
  provider_payment_id: string | null
  invoice_url: string | null
  paid_at: string | null
  created_at: string
}

export interface SubscriptionUsage {
  brandsCount: number
  activeCampaignsCount: number
}

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  trialing: 'Período de teste (7 dias)',
  active: 'Ativo',
  past_due: 'Pagamento pendente',
  canceled: 'Cancelado',
  expired: 'Expirado',
}

export const SUBSCRIPTION_STATUS_TONE: Record<SubscriptionStatus, BadgeTone> = {
  trialing: 'purple',
  active: 'success',
  past_due: 'danger',
  canceled: 'warning',
  expired: 'muted',
}
