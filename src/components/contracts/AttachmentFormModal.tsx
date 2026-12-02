import { FileUp, Paperclip } from 'lucide-react'
import * as React from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { listBrands } from '@/services/brandService'
import { type CampaignWithStats, listCampaigns } from '@/services/campaignService'
import { listContracts, uploadAttachment } from '@/services/contractsService'
import {
  type Attachment,
  ATTACHMENT_TYPE_LABELS,
  type AttachmentType,
  type Brand,
  type Contract,
} from '@/types/database'

const TYPE_OPTIONS = (Object.keys(ATTACHMENT_TYPE_LABELS) as AttachmentType[]).map(
  (k) => ({ value: k, label: ATTACHMENT_TYPE_LABELS[k] })
)

interface AttachmentFormModalProps {
  open: boolean
  onClose: () => void
  onUploaded: (attachment: Attachment) => void
  defaultContractId?: string
}

export function AttachmentFormModal({
  open,
  onClose,
  onUploaded,
  defaultContractId,
}: AttachmentFormModalProps) {
  const { user } = useAuth()
  const fileRef = React.useRef<HTMLInputElement>(null)

  const [selectedFile, setSelectedFile] = React.useState<File | null>(null)
  const [attachmentType, setAttachmentType] = React.useState<AttachmentType>('contract')
  const [brandId, setBrandId] = React.useState('')
  const [campaignId, setCampaignId] = React.useState('')
  const [contractId, setContractId] = React.useState('')
  const [isUploading, setIsUploading] = React.useState(false)

  const [brands, setBrands] = React.useState<Brand[]>([])
  const [campaigns, setCampaigns] = React.useState<CampaignWithStats[]>([])
  const [contracts, setContracts] = React.useState<Contract[]>([])

  React.useEffect(() => {
    if (!open) return
    setSelectedFile(null)
    setAttachmentType(defaultContractId ? 'contract' : 'briefing')
    setBrandId('')
    setCampaignId('')
    setContractId(defaultContractId ?? '')

    let active = true
    Promise.all([listBrands(), listCampaigns(), listContracts()])
      .then(([b, c, ct]) => {
        if (!active) return
        setBrands(b)
        setCampaigns(c)
        setContracts(ct)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [open, defaultContractId])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return
    if (!selectedFile) {
      toast.error('Selecione um arquivo para anexar.')
      return
    }
    if (selectedFile.size > 20 * 1024 * 1024) {
      toast.error('O tamanho máximo permitido é de 20 MB.')
      return
    }

    setIsUploading(true)
    try {
      const saved = await uploadAttachment(user.id, {
        file: selectedFile,
        attachment_type: attachmentType,
        brand_id: brandId || null,
        campaign_id: campaignId || null,
        contract_id: contractId || null,
      })
      toast.success('Documento armazenado com segurança!')
      onUploaded(saved)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar documento.')
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Anexar documento protegido"
      description="Os arquivos são armazenados de forma privada no Supabase Storage com acesso exclusivo da sua conta."
      maxWidthClassName="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div
          onClick={() => fileRef.current?.click()}
          className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-creora-border bg-creora-bg/60 p-6 text-center transition-colors hover:border-creora-purple/60 hover:bg-creora-lilac-light/25"
        >
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
          />
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-creora-lilac-light text-creora-purple">
            <FileUp className="h-5 w-5" />
          </div>
          {selectedFile ? (
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-creora-text">
                {selectedFile.name}
              </p>
              <p className="text-xs text-creora-muted">
                {(selectedFile.size / 1024 / 1024).toFixed(2)} MB • Clique para trocar
              </p>
            </div>
          ) : (
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-creora-text">
                Clique para selecionar um arquivo
              </p>
              <p className="text-xs text-creora-muted">
                PDF, DOC, imagens, comprovantes ou referências (até 20 MB)
              </p>
            </div>
          )}
        </div>

        <Select
          label="Tipo de documento *"
          value={attachmentType}
          onChange={(e) => setAttachmentType(e.target.value as AttachmentType)}
          options={TYPE_OPTIONS}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Marca (opcional)"
            value={brandId}
            onChange={(e) => setBrandId(e.target.value)}
            options={[
              { value: '', label: 'Sem marca' },
              ...brands.map((b) => ({ value: b.id, label: b.name })),
            ]}
          />

          <Select
            label="Campanha (opcional)"
            value={campaignId}
            onChange={(e) => setCampaignId(e.target.value)}
            options={[
              { value: '', label: 'Sem campanha' },
              ...campaigns.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
        </div>

        <Select
          label="Contrato vinculado (opcional)"
          value={contractId}
          onChange={(e) => setContractId(e.target.value)}
          options={[
            { value: '', label: 'Sem contrato vinculado' },
            ...contracts.map((ct) => ({ value: ct.id, label: ct.title })),
          ]}
        />

        <div className="flex items-center justify-end gap-2.5 border-t border-creora-border pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isUploading}
          >
            Cancelar
          </Button>
          <Button type="submit" isLoading={isUploading}>
            <Paperclip className="h-4 w-4" />
            Enviar documento
          </Button>
        </div>
      </form>
    </Modal>
  )
}
