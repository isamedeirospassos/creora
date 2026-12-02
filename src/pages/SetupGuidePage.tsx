import { Check, Copy, Database, KeyRound, ShieldCheck, Terminal } from 'lucide-react'
import * as React from 'react'
import { Logo } from '@/components/brand/Logo'
import { Badge, Card, CardContent } from '@/components/ui/Card'

const ENV_SNIPPET = `VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=sua_chave_publica_anon_aqui`

export function SetupGuidePage() {
  const [copied, setCopied] = React.useState(false)

  const handleCopy = async () => {
    await navigator.clipboard.writeText(ENV_SNIPPET)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="min-h-screen bg-creora-bg px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="flex flex-col items-center text-center space-y-3">
          <Logo size="lg" />
          <Badge variant="purple">Configuração Inicial Obrigatória</Badge>
          <h1 className="font-heading text-2xl sm:text-3xl font-semibold text-creora-text">
            Conecte seu banco de dados Supabase
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-creora-muted">
            A CREORA opera 100% com persistência real, autenticação segura e Row Level
            Security. Nenhuma credencial fictícia foi inserida — siga os 3 passos abaixo
            para ativar seu ambiente.
          </p>
        </div>

        <div className="space-y-4">
          <Card>
            <CardContent className="p-6 space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-creora-lilac-light text-creora-purple">
                  <Database className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-heading text-base font-semibold text-creora-text">
                    1. Execute as migrations SQL no Supabase
                  </h2>
                  <p className="text-xs text-creora-muted">
                    Crie um projeto no Supabase e abra o menu SQL Editor
                  </p>
                </div>
              </div>
              <p className="text-sm text-creora-text leading-relaxed">
                Copie e execute na ordem os dois arquivos gerados no seu repositório:
              </p>
              <ul className="space-y-1.5 rounded-xl bg-creora-bg p-3.5 text-xs font-mono text-creora-text border border-creora-border">
                <li>1. supabase/migrations/00001_initial_schema.sql</li>
                <li>2. supabase/migrations/00002_storage_buckets.sql</li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-creora-lilac-light text-creora-purple">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-heading text-base font-semibold text-creora-text">
                    2. Crie o arquivo .env na raiz do projeto
                  </h2>
                  <p className="text-xs text-creora-muted">
                    Em Project Settings → API no painel do Supabase, copie a Project URL e a chave anon/public
                  </p>
                </div>
              </div>

              <div className="relative rounded-xl border border-creora-border bg-[#221E27] p-4 text-xs font-mono text-[#FAF8F5]">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-sans text-white hover:bg-white/20 transition-colors cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar modelo
                    </>
                  )}
                </button>
                <pre className="overflow-x-auto leading-relaxed pr-24">{ENV_SNIPPET}</pre>
              </div>

              <div className="flex items-start gap-2 text-xs text-creora-muted">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-creora-purple" />
                <span>
                  Nunca utilize a chave <code className="font-mono text-creora-text">service_role</code> no
                  frontend. Toda a proteção de dados é garantida via políticas RLS no PostgreSQL.
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 space-y-2">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-creora-lilac-light text-creora-purple">
                  <Terminal className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-heading text-base font-semibold text-creora-text">
                    3. Reinicie o servidor de desenvolvimento
                  </h2>
                  <p className="text-xs text-creora-muted">
                    Assim que salvar o arquivo <code className="font-mono">.env</code>, recarregue ou reinicie <code className="font-mono">npm run dev</code>.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
