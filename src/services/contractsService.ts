import {
  createPrivateDocumentSignedUrl,
  getSupabase,
  removePrivateDocument,
  uploadPrivateDocument,
} from '@/lib/supabase'
import type {
  Attachment,
  AttachmentType,
  Contract,
  ContractStatus,
} from '@/types/database'

export interface ContractInput {
  brand_id: string
  campaign_id?: string | null
  title: string
  start_date?: string | null
  end_date?: string | null
  image_rights_end_date?: string | null
  has_exclusivity: boolean
  exclusivity_details?: string | null
  max_revisions: number
  notes?: string | null
  status: ContractStatus
}

export interface AttachmentUploadInput {
  file: File
  attachment_type: AttachmentType
  brand_id?: string | null
  campaign_id?: string | null
  contract_id?: string | null
}

function clean(value?: string | null): string | null {
  const v = value?.trim()
  return v ? v : null
}

export async function listContracts(): Promise<Contract[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('contracts')
    .select('*, brands(id, name), campaigns!contracts_campaign_id_fkey(id, name)')
    .order('created_at', { ascending: false })

  if (error) throw new Error(`Erro ao carregar contratos: ${error.message}`)
  return (data ?? []) as Contract[]
}

export async function createContract(
  userId: string,
  input: ContractInput
): Promise<Contract> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('contracts')
    .insert({
      user_id: userId,
      brand_id: input.brand_id,
      campaign_id: clean(input.campaign_id),
      title: input.title.trim(),
      start_date: clean(input.start_date),
      end_date: clean(input.end_date),
      image_rights_end_date: clean(input.image_rights_end_date),
      has_exclusivity: input.has_exclusivity,
      exclusivity_details: input.has_exclusivity
        ? clean(input.exclusivity_details)
        : null,
      max_revisions: input.max_revisions,
      notes: clean(input.notes),
      status: input.status,
    })
    .select('*, brands(id, name), campaigns!contracts_campaign_id_fkey(id, name)')
    .single()

  if (error) throw new Error(`Erro ao cadastrar contrato: ${error.message}`)
  return data as Contract
}

export async function updateContract(
  userId: string,
  contractId: string,
  input: ContractInput
): Promise<Contract> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('contracts')
    .update({
      brand_id: input.brand_id,
      campaign_id: clean(input.campaign_id),
      title: input.title.trim(),
      start_date: clean(input.start_date),
      end_date: clean(input.end_date),
      image_rights_end_date: clean(input.image_rights_end_date),
      has_exclusivity: input.has_exclusivity,
      exclusivity_details: input.has_exclusivity
        ? clean(input.exclusivity_details)
        : null,
      max_revisions: input.max_revisions,
      notes: clean(input.notes),
      status: input.status,
    })
    .eq('id', contractId)
    .eq('user_id', userId)
    .select('*, brands(id, name), campaigns!contracts_campaign_id_fkey(id, name)')
    .single()

  if (error) throw new Error(`Erro ao atualizar contrato: ${error.message}`)
  return data as Contract
}

export async function deleteContract(
  userId: string,
  contractId: string
): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('contracts')
    .delete()
    .eq('id', contractId)
    .eq('user_id', userId)
  if (error) throw new Error(`Erro ao excluir contrato: ${error.message}`)
}

// ============================================================================
// ANEXOS E DOCUMENTOS PRIVADOS (SUPABASE STORAGE)
// ============================================================================

export async function listAttachments(): Promise<Attachment[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('attachments')
    .select('*, brands(id, name), campaigns(id, name), contracts(id, title)')
    .order('created_at', { ascending: false })

  if (error) throw new Error(`Erro ao carregar documentos: ${error.message}`)
  return (data ?? []) as Attachment[]
}

export async function uploadAttachment(
  userId: string,
  input: AttachmentUploadInput
): Promise<Attachment> {
  const supabase = getSupabase()
  const { filePath } = await uploadPrivateDocument({
    userId,
    file: input.file,
  })

  const { data, error } = await supabase
    .from('attachments')
    .insert({
      user_id: userId,
      brand_id: clean(input.brand_id),
      campaign_id: clean(input.campaign_id),
      contract_id: clean(input.contract_id),
      attachment_type: input.attachment_type,
      file_name: input.file.name,
      file_path: filePath,
      file_size: input.file.size,
      mime_type: input.file.type || null,
    })
    .select('*, brands(id, name), campaigns(id, name), contracts(id, title)')
    .single()

  if (error) {
    // Limpa arquivo órfão do storage se o insert no banco falhar
    await removePrivateDocument(filePath).catch(() => {})
    throw new Error(`Erro ao salvar registro do documento: ${error.message}`)
  }

  return data as Attachment
}

export async function openAttachmentSignedUrl(filePath: string): Promise<string> {
  return createPrivateDocumentSignedUrl(filePath, 300)
}

export async function deleteAttachment(
  userId: string,
  attachment: Attachment
): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('attachments')
    .delete()
    .eq('id', attachment.id)
    .eq('user_id', userId)

  if (error) throw new Error(`Erro ao excluir documento: ${error.message}`)
  await removePrivateDocument(attachment.file_path).catch(() => {})
}
