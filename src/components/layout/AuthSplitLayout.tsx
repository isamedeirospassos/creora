import { Sparkles, CheckCircle2 } from 'lucide-react'
import * as React from 'react'
import { Logo } from '@/components/brand/Logo'

const CURRENT_YEAR = new Date().getFullYear()

export function AuthSplitLayout({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr] bg-creora-bg">
      {/* Lado institucional elegante (desktop) */}
      <div className="hidden lg:flex flex-col justify-between border-r border-creora-border bg-white p-12 xl:p-16">
        <Logo size="lg" />

        <div className="max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-creora-lilac-light px-3.5 py-1 text-xs font-medium text-creora-purple">
            <Sparkles className="h-3.5 w-3.5" />
            Gestão profissional para criadoras UGC
          </div>

          <h2 className="font-heading text-3xl xl:text-[34px] font-semibold leading-tight text-creora-text">
            Sua carreira criativa organizada com leveza e precisão.
          </h2>

          <p className="text-sm leading-relaxed text-creora-muted">
            Centralize parcerias com marcas, briefings, entregas, agenda de gravações,
            produtos recebidos e controle financeiro em um só espaço.
          </p>

          <ul className="space-y-3 pt-2 text-sm text-creora-text">
            {[
              'Relacionamento completo com marcas parceiras',
              'Controle claro de campanhas, prazos e aprovações',
              'Visão financeira real separando faturamento e permutas',
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-creora-purple" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-creora-muted">
          © {CURRENT_YEAR} creora. Ambiente seguro com proteção individual de dados.
        </p>
      </div>

      {/* Área do formulário */}
      <div className="flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-12">
        <div className="mx-auto w-full max-w-md space-y-7">
          <div className="lg:hidden">
            <Logo size="md" />
          </div>

          <div className="space-y-1.5">
            <h1 className="font-heading text-2xl font-semibold text-creora-text">
              {title}
            </h1>
            <p className="text-sm text-creora-muted">{subtitle}</p>
          </div>

          <div className="rounded-2xl border border-creora-border bg-white p-6 sm:p-7 shadow-[0_2px_14px_-4px_rgba(48,43,53,0.06)]">
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
