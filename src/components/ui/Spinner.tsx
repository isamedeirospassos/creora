import { Loader2 } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { cn } from '@/lib/utils'

export function Spinner({ className }: { className?: string }) {
  return (
    <Loader2
      className={cn('h-5 w-5 animate-spin text-creora-purple', className)}
    />
  )
}

export function FullScreenLoader({ label = 'Carregando seu espaço criativo...' }: { label?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-creora-bg p-6">
      <Logo size="lg" />
      <div className="flex items-center gap-2.5 text-sm text-creora-muted">
        <Spinner className="h-4 w-4" />
        <span>{label}</span>
      </div>
    </div>
  )
}
