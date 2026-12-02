# creora. — Plataforma de Gestão para Criadoras de Conteúdo UGC

Aplicação SaaS moderna para gestão profissional de carreira UGC (marcas, campanhas, gravações, entregas, produtos, contratos e finanças).

---

## Status de Implementação — Todas as Etapas (1 a 6) Concluídas

### Etapa 1 — Fundação, Autenticação, Dashboard e Marcas
- **Estrutura & Arquitetura**: React + TypeScript + Vite + Tailwind CSS + React Router + React Hook Form + Zod + Recharts + Lucide + Supabase JS.
- **Design System Oficial**: Paleta CREORA (`#8063A8`, `#B9A4D6`, `#EDE6F5`, `#FAF8F5`, `#FFFFFF`, `#302B35`, `#918B98`), tipografia `Manrope` + `Inter`, logotipo `creora.` e símbolo compacto SVG.
- **Banco de Dados & Segurança**: Migrations PostgreSQL (`00001` a `00005`) com **Row Level Security (RLS)** ativo em todas as 15 tabelas privadas e buckets do Supabase Storage.
- **Autenticação & Perfil**: Login, Cadastro, Google OAuth, Recuperação/Redefinição de senha, Logout, Onboarding para novas usuárias, Perfil pessoal com upload de foto (`avatars`) e preferências de notificações persistidas.
- **Dashboard Principal**: 8 cards de indicadores em tempo real, gráfico financeiro mensal no Recharts, calendário semanal resumido, próximas atividades e alertas inteligentes.
- **Módulo de Marcas**: CRUD completo com prevenção de duplicidade, upload de logo (`brand-logos`), busca, filtros por status e página de detalhes (`/marcas/:id`).

### Etapa 2 — Campanhas e Entregáveis
- Campanhas vinculadas a marcas (tipos: paga, permuta, híbrida, afiliada), com valor combinado e permuta registrados separadamente.
- Entregáveis por campanha (formato, quantidade, datas, status, link e feedback da marca).
- Visualização em lista e Kanban (arrastar e soltar no desktop, seletor de status no celular).

### Etapa 3 — Agenda, Gravações, Tarefas e Lembretes
- Agenda com visualizações **Mensal**, **Semanal** e **Diária** no fuso `America/Sao_Paulo`.
- Cadastro, edição, reagendamento rápido, conclusão e exclusão de compromissos, filtros por marca/tipo/status e sincronização opcional sem duplicidade a partir de campanhas (`source_key` único).
- Gestão completa de **Tarefas e Lembretes** com prioridades e painel de lembretes próximos.

### Etapa 4 — Financeiro
- Receitas (campanhas, sinais, afiliadas, comissões e outras), parcelamentos (até 12x), **recebimentos parciais** com histórico em `payment_transactions` e registro de despesas em 8 categorias.
- Indicadores reais (faturamento mensal, recebido, a receber, despesas, resultado operacional, faturamento por marca e por tipo de parceria) — **mantendo permutas estritamente separadas**.

### Etapa 5 — Produtos Recebidos, Ideias e Roteiros, Contratos e Documentos
- **Produtos Recebidos**: rastreio, upload de fotos (`product-photos`), status, prazo de produção e vínculo opcional com campanha.
- **Ideias e Roteiros**: banco de ideias com imagem de referência (`idea-images`) e conversão direta de ideia para roteiro completo (gancho, desenvolvimento, benefícios, CTA, legenda, hashtags).
- **Contratos e Documentos**: controle de vigência, exclusividade, revisões e direitos de uso de imagem com alertas automáticos de vencimento + anexos privados no bucket `documents` com URLs assinadas protegidas por RLS.

### Etapa 6 — Relatórios, Notificações, Busca Global e Testes
- **Relatórios** (`/relatorios`): filtros por período, marca e parceria, 9 indicadores completos, gráficos Recharts e **exportação real em PDF e Excel (.xlsx)**.
- **Automações de Notificações**: sincronização sem duplicidade na tabela `notifications` respeitando preferências do perfil.
- **Busca Global**: pesquisa instantânea de marcas, campanhas, produtos e áreas de navegação no cabeçalho.

---

## Configuração Externa Obrigatória (Supabase)

1. Crie um projeto no [Supabase](https://supabase.com).
2. No painel do Supabase, acesse **SQL Editor** e execute **na ordem** todas as migrations:
   - `supabase/migrations/00001_initial_schema.sql`
   - `supabase/migrations/00002_storage_buckets.sql`
   - `supabase/migrations/00003_campaign_uniqueness.sql`
   - `supabase/migrations/00004_agenda_and_tasks.sql`
   - `supabase/migrations/00005_creative_assets_and_indexes.sql`
   - `supabase/migrations/00006_subscriptions_and_plans.sql`
   - `supabase/migrations/00007_mercadopago_provider.sql`
3. Em **Project Settings → API**, copie a **Project URL** e a chave pública **`anon` / `publishable`** (nunca utilize a chave `service_role` no frontend).
4. Na raiz deste repositório, copie `.env.example` para `.env` e preencha:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua_chave_publica_anon
```

### Habilitar Login e Cadastro com Google (OAuth)

1. No [Google Cloud Console](https://console.cloud.google.com/apis/credentials):
   - Configure a tela de permissão OAuth (*OAuth consent screen*).
   - Crie uma credencial **OAuth 2.0 Client ID** do tipo **Web application**.
   - Em **Authorized redirect URIs**, adicione a URL de callback do seu projeto Supabase:
     `https://SEU-PROJETO.supabase.co/auth/v1/callback`
2. No painel do **Supabase**:
   - Vá em **Authentication → Providers → Google**, ative o provedor e cole o **Client ID** e o **Client Secret** gerados pelo Google.
   - Vá em **Authentication → URL Configuration**:
     - Em **Site URL**, defina `http://localhost:5173` (ou seu domínio de produção).
     - Em **Redirect URLs**, adicione `http://localhost:5173/auth/callback`.

---

## Como Executar Localmente

```bash
# Instalar dependências
npm install

# Iniciar ambiente de desenvolvimento
npm run dev

# Verificar tipagem TypeScript e gerar build de produção
npm run build
```

---

## Planos, Assinaturas e Gateway de Pagamento (Migration 00006 + Edge Functions)

- **Planos configurados**:
  - **Free** (`free`, R$ 0,00/mês): até 2 marcas, até 3 campanhas ativas, entregáveis básicos (até 5 por campanha), agenda/financeiro/dashboard básicos.
  - **Creator** (`creator`, R$ 19,90/mês): marcas ilimitadas, até 15 campanhas ativas, até 20 entregáveis por campanha, agenda/financeiro completos, permutas, produtos recebidos, banco de ideias e roteiros, relatórios básicos.
  - **Creator Pro** (`creator_pro`, R$ 34,90/mês): campanhas e entregáveis ilimitados, Kanban completo, contratos e direitos de imagem, relatórios avançados e exportação em PDF/Excel.
- **Período de teste**: novas contas recebem 7 dias gratuitos do **Creator Pro** (`status = 'trialing'`), retornando automaticamente para **Free** ao término caso não exista assinatura paga — preservando 100% dos dados cadastrados.
- **Segurança & Banco de Dados**:
  - Limites e recursos exclusivos são validados por **triggers PostgreSQL** e RLS (`user_subscriptions` e `subscription_payments` possuem somente política `SELECT` para o próprio usuário).
  - Nenhum dado de cartão é armazenado na CREORA e nenhum plano pago é liberado apenas pelo clique no frontend.

### Credenciais do Gateway (Configurar apenas como Secrets nas Edge Functions do Supabase)

As Edge Functions ficam em `supabase/functions/create-checkout-session/index.ts` e `supabase/functions/payment-webhook/index.ts`. Configure as chaves privadas no Supabase (`supabase secrets set ...`), **nunca** no `.env` do frontend:

- Para **Mercado Pago — Assinaturas no Brasil** (`PAYMENT_PROVIDER=mercadopago`, padrão):
  - `MERCADOPAGO_ACCESS_TOKEN` (Token de acesso privado do painel de desenvolvedores do Mercado Pago)
  - `MERCADOPAGO_WEBHOOK_SECRET` (opcional, recomendado para validar assinatura `x-signature` dos webhooks)
- Para **Asaas — Cartão e Pix recorrente no Brasil** (`PAYMENT_PROVIDER=asaas`):
  - `ASAAS_API_KEY`
  - `ASAAS_WEBHOOK_TOKEN`
  - `ASAAS_BASE_URL` (opcional; padrão `https://api.asaas.com/v3`, ou `https://sandbox.asaas.com/api/v3` em homologação)
- Para **Stripe** (`PAYMENT_PROVIDER=stripe`):
  - `STRIPE_SECRET_KEY`
  - `STRIPE_WEBHOOK_SECRET`
  - `STRIPE_PRICE_CREATOR_MONTHLY`, `STRIPE_PRICE_CREATOR_PRO_MONTHLY` (e `*_ANNUAL` quando ativar ciclo anual)
