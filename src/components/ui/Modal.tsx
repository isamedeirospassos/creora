import { AlertTriangle, X } from 'lucide-react'
import * as React from 'react'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: React.ReactNode
  maxWidthClassName?: string
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClassName = 'max-w-xl',
}: ModalProps) {
  React.useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = prevOverflow
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="creora-modal-title"
    >
      <div
        className="fixed inset-0 bg-[#302B35]/35 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={cn(
          'relative z-10 flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-creora-border bg-white shadow-xl',
          maxWidthClassName
        )}
      >
        <div className="flex items-start justify-between border-b border-creora-border px-6 py-4">
          <div className="space-y-0.5 pr-4">
            <h2
              id="creora-modal-title"
              className="font-heading text-lg font-semibold text-creora-text"
            >
              {title}
            </h2>
            {description && (
              <p className="text-xs text-creora-muted">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="rounded-lg p-1.5 text-creora-muted transition-colors hover:bg-creora-bg hover:text-creora-text cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  )
}

interface ConfirmDialogProps {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  isLoading?: boolean
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Excluir',
  cancelLabel = 'Cancelar',
  isLoading = false,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidthClassName="max-w-md">
      <div className="space-y-5">
        <div className="flex items-start gap-3.5 rounded-xl border border-status-danger-border bg-status-danger-bg/60 p-3.5">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-status-danger-text" />
          <p className="text-sm leading-relaxed text-creora-text">{description}</p>
        </div>
        <div className="flex items-center justify-end gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isLoading}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={onConfirm}
            isLoading={isLoading}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
