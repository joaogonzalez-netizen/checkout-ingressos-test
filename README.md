# Checkout de Ingressos

Plataforma própria de venda de ingressos (substitui a Sympla) para shows de comédia e teatro: **página de venda** por evento, **pagamento** com cartão e Pix (Asaas), **backoffice** para a produção, **conferência na porta** por QR Code e **rastreamento** do Meta (Pixel + Conversions API).

Stack: Next.js 16 (App Router) · React 19 · Prisma 7 · Postgres · TypeScript.

> **Next.js 16 não é o Next que a maioria conhece** (middleware virou `proxy.ts`, `params` e `cookies()` são assíncronos etc.). Antes de mexer em rotas, leia o guia em `node_modules/next/dist/docs/` e o `AGENTS.md`.

## Estado atual (leia primeiro)

| Item | Situação |
| --- | --- |
| Código | Branch `feat/checkout-fase-1`, no GitHub: `joaogonzalez-netizen/checkout-ingressos-test` (privado). A `main` só tem o commit inicial: nunca foi feito o merge. |
| Produção (Vercel) | `https://checkout-ingressos-xi.vercel.app`, projeto `checkout-ingressos`. **O banco de produção (Supabase) está pausado/inacessível**: as páginas de evento dão erro 500. Ver "Banco de dados". |
| Pagamentos | Em produção rodam em **modo simulado** (`DEMO_MODE=1`): nenhum valor é cobrado. A Asaas real ainda não foi ligada. |
| Lugar marcado | O editor de mapas de teatros (Locais) existe, mas **ainda não está ligado ao evento nem à venda**. Hoje os eventos são "sem lugar marcado". |
| E-mail ao comprador | **Não existe.** A página promete "ingresso enviado por e-mail", mas nada é enviado. O comprador vê o ingresso na confirmação e em *Meus ingressos*. |
| Última migração | `20261003000000_venues`. **Ela só foi aplicada no banco local de teste**, não na produção. |

## O que o sistema faz

**Página de venda** (`/e/{slug}`): capa do evento sobre fundo desfocado escuro, data/local/classificação, vídeo no formato Reels, informações do evento e só depois a compra, **em duas etapas** (1. ingressos; 2. dados e pagamento, liberada pelo botão Continuar). Taxa de serviço de 10%, máximo de 10 ingressos por compra, cartão em 1/2/3/6x sem juros e 12x com juros, Pix à vista. Reserva de 15 min.

**Meus ingressos** (`/meus-ingressos`): o comprador informa CPF (ou celular) **e** o e-mail da compra e vê os QR Codes dos pedidos pagos. Limite de 10 consultas por IP a cada 10 min.

**Backoffice** (`/admin`, só perfil Admin): menu único com Eventos, Vendas, Check-in, Artistas, Locais e, em Sistema, Usuários e Configurações.
- **Artistas:** logo, cores (escolhe a principal; as outras 3 são sugeridas e editáveis, com alerta de contraste), pixel do Meta e textos padrão. Imagens **não** são do artista: header, vídeo e imagem de compartilhamento são de cada evento.
- **Eventos:** abas Próximos / Passados / Arquivados, busca, filtro por artista e paginação (pensado para centenas por ano). Dentro do evento: Visão geral, Vendas, Check-in e Configurar (6 etapas: dados, página, ingressos, lugares, pixel e publicação, com checklist para publicar).
- **Locais (teatros):** cadastro de mapa de poltronas reaproveitável. Ver "Mapas de teatro".
- **Check-in:** link por evento (`/conferencia/{token}`) com PIN de 6 números para a equipe da porta. Lê o QR pela câmera do celular (padrão), código de 4 caracteres ou nome/telefone, e mostra **a compra inteira** para liberar todos ou só alguns ingressos.
- **Usuários:** liberar acesso com senha forte e troca obrigatória no primeiro login.

Todas as regras detalhadas estão em:
- [Regras do Backoffice](docs/regras-backoffice.md)
- [Regras das páginas de venda](docs/regras-paginas-de-venda.md)

## Rodar localmente

Pré-requisito: Node 20+ e npm.

```bash
npm install
cp .env.example .env        # preencha os segredos (veja "Variáveis de ambiente")
npm run db                  # terminal 1: Postgres embutido (PGlite) na porta 54329
npm run db:migrate          # terminal 2: cria as tabelas
npm run db:seed             # cria o admin do .env e um evento de exemplo
npm run dev                 # http://localhost:3000
```

- Backoffice: `http://localhost:3000/admin` (login com `ADMIN_EMAIL` / `ADMIN_PASSWORD` do `.env`).
- Página de exemplo: `http://localhost:3000/e/ivangelica-belo-horizonte-2026-11-20`.
- **Sem `ASAAS_API_KEY` o app roda em modo simulado:** a cobrança abre uma fatura local em `/dev/asaas/[id]`, com botões para aprovar, recusar ou deixar vencer (passam pelo mesmo tratamento do webhook real).
- O PGlite tem uma sessão só para todas as conexões, por isso o `.env` de dev usa `DATABASE_POOL_MAX=1`. Com Postgres de verdade, remova a variável.
- A câmera do celular (QR) exige **HTTPS**: no `localhost` do computador funciona; pelo IP da rede local, no celular, não.

Verificações antes de qualquer commit:

```bash
npm run typecheck && npm run lint
```

## Variáveis de ambiente

| Variável | Para quê |
| --- | --- |
| `DATABASE_URL` | Banco Postgres. Se `SUPA_POSTGRES_URL` existir (integração Supabase da Vercel), ela tem prioridade. |
| `DATABASE_POOL_MAX` | Só para o PGlite local (`1`). |
| `APP_URL` | URL pública (links dos pedidos, da portaria e callback da Asaas). |
| `SESSION_SECRET`, `ENCRYPTION_KEY`, `TICKET_HMAC_SECRET`, `CRON_SECRET` | Segredos (`openssl rand -base64 32`). `ENCRYPTION_KEY` protege o token do Meta no banco; `TICKET_HMAC_SECRET` assina os QR Codes; **trocar qualquer um invalida o que foi gerado com o anterior**. |
| `ASAAS_API_KEY`, `ASAAS_ENV`, `ASAAS_WEBHOOK_TOKEN` | Pagamento real. Sem a chave, fora de produção, entra o modo simulado. |
| `DEMO_MODE` | `1` força pagamento simulado (usado em produção enquanto a Asaas não está ligada). |
| `TERMS_URL`, `PRIVACY_URL` | Links de Termos e Privacidade (hoje apontam para endereços provisórios). |
| `BLOB_READ_WRITE_TOKEN` | Armazenamento de imagens e vídeo (Vercel Blob). Sem ele, grava em `./.uploads` (só dev). |
| `ANTHROPIC_API_KEY` (e opcional `ANTHROPIC_MODEL`) | Leitura de mapas de teatro em imagem por IA. Sem a chave, só PDFs com texto são lidos. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`, `SEED_SAMPLE_EVENT` | Usados só pelo `npm run db:seed`. |

**Nunca** coloque segredos no repositório: `.env*` está no `.gitignore`.

## Banco de dados

- Prisma 7 com o adaptador `@prisma/adapter-pg`. O schema fica em `prisma/schema.prisma` e as migrations em `prisma/migrations/` (16, aplicadas com `prisma migrate deploy`).
- **Produção usa Supabase** (projeto `checkout-ingressos-supabase`, região São Paulo, criado pelo marketplace da Vercel; variáveis com prefixo `SUPA_`). A conexão valida o certificado com a CA oficial do Supabase embutida em `src/lib/db-config.ts` (não se desliga a verificação).
- **RLS ligado em todas as tabelas** (migrations `enable_rls` e `venues`), para bloquear a API REST pública do Supabase. O app conecta como dono das tabelas e ignora RLS.
- **Problema conhecido:** no plano grátis o Supabase **pausa o projeto após dias sem uso**. Foi o que aconteceu (erro `tenant/user ... not found` e erro 500 no site). Para voltar: abrir o painel do Supabase do projeto e clicar em **Restore project**; depois aplicar as migrations pendentes (`npx prisma migrate deploy`) e publicar. Para não repetir, usar o plano pago ou um acesso agendado ao banco.
- O PGlite local (`./.pglite`) tem dados de teste (pedidos fictícios, um teatro de exemplo).
- Dinheiro em centavos, datas em UTC (exibidas no fuso de Brasília), pedidos nunca são apagados.

## Deploy

- Vercel, projeto `checkout-ingressos`, região `gru1`. `vercel.json` define o cron diário `GET /api/cron/expire-holds` (06:00 UTC), protegido por `CRON_SECRET`, que libera reservas vencidas. A página do evento também libera as reservas vencidas ao abrir.
- Publicar: `vercel deploy --prod`. Antes, aplicar as migrations pendentes no banco de produção.
- O armazenamento de arquivos em produção é o Vercel Blob. O vídeo sobe direto do navegador para o Blob (a função da Vercel aceita só 4,5 MB de corpo).
- Segredos de produção ficam na Vercel como variáveis **sensíveis**.

## Pagamento (Asaas)

1. Crie a chave de API (sandbox primeiro): `ASAAS_API_KEY` e `ASAAS_ENV=sandbox`.
2. Em Integrações → Webhooks, aponte para `https://SEU_DOMINIO/api/webhooks/asaas` com o token de `ASAAS_WEBHOOK_TOKEN`. Eventos de cobrança: confirmada, recebida, vencida, removida, estornada, reprovada.
3. Cadastre o domínio na Asaas (retorno do cartão).
4. Para vender de verdade, **remova `DEMO_MODE`** e garanta `ASAAS_API_KEY`.

Como funciona: o cartão é digitado na **fatura hospedada da Asaas** (nenhum dado de cartão passa pelo nosso servidor); o Pix mostra o QR na página. O pedido só vira "pago" quando a Asaas confirma, pelo webhook (autenticado e idempotente) ou por consulta ativa quando o webhook atrasa. A reserva de estoque é atômica (`UPDATE ... WHERE reservado + qtd <= quantidade`).

## Mapas de teatro (Locais)

Cada teatro é cadastrado uma vez, com setores (Plateia A, Camarote D…) e fileiras escritas em texto, uma por linha:

```
A: 1-21                     # poltronas de 1 a 21
B: 1-21, 23-29              # pula o 22
C: 1-7 | 8-21               # | = corredor no meio da fileira
D: 2-34:2 ; dir=desc        # lado par, numeração decrescendo
E: 1-20 ; pcd=19-20 ; cortesia=6-10
```

Poltronas especiais (`pcd`, `obeso`, `cortesia`, `cabine`, `bloqueada`) ficam **fora da venda online**. A gramática e os limites estão em `src/lib/venue-map.ts` (testada contra os totais reais dos PDFs: Marista = 908).

**Importar do PDF** (painel ao lado do editor):
- **PDF com texto (vetorial):** lido no navegador, sem IA, reconstruindo fileiras pela posição dos números (`src/lib/venue-pdf.ts`).
- **PDF em imagem:** o botão "Ler o mapa com IA" envia só as páginas escolhidas para a API da Claude (`src/lib/venue-ai.ts`, rota `/api/admin/venues/read-map`). **A IA só propõe**: o resultado vai para o editor, que compara cada setor com os totais citados no PDF ("✓ Confere" / "✕ Difere"). O resultado da IA em PDFs reais **ainda não foi validado** (faltava a chave).

Próximas fases: (2) escolher o Local no evento, vender várias poltronas por compra, preço por setor e poltrona no check-in; (3) validar a leitura por IA com os PDFs dos teatros.

## Estrutura do código

```
prisma/                 schema e migrations
src/app/admin/          backoffice (artists, events, orders, checkin, venues, users, settings)
src/app/e/[slug]/       página de venda
src/app/pedido/[id]/    confirmação do pedido (acesso por token secreto)
src/app/meus-ingressos/ consulta pública de ingressos
src/app/conferencia/    conferência da portaria (link + PIN)
src/app/api/            checkout, webhooks da Asaas, cron, upload de mídia, leitura de mapa
src/components/         template da página de venda e componentes do mapa
src/lib/                regras de negócio (orders, money, asaas, tickets, door, venue-*, auth...)
docs/                   regras do backoffice e das páginas de venda
```

Arquivos-chave: `src/lib/orders.ts` (pedido, reserva, pagamento, webhook), `src/lib/money.ts` (taxa, parcelas, limites), `src/lib/checkin.ts` (validação atômica de ingresso), `src/lib/door.ts` (link e PIN da portaria), `src/proxy.ts` (proteção do `/admin`).

## Segurança (resumo)

- Login com bcrypt (custo 12), bloqueio de 15 min após 5 erros, sessão em cookie assinado que cai quando a senha muda ou a conta é desativada.
- QR Code assinado com HMAC: recusa QR adulterado ou de outro evento.
- Portaria: PIN com hash, bloqueio após 8 erros, sessão própria que não dá acesso ao backoffice e expira 24 h depois do evento.
- Upload sem SVG (risco de XSS); dados de comprador (CPF, e-mail, telefone) só em hash para o Meta; consulta pública com limite por IP e sem dados pessoais na URL.
- Toda ação sensível vai para a tabela `audit_log`.

## Pendências antes de vender de verdade

1. **Restaurar o banco de produção** e aplicar a migration `venues`.
2. **Envio de e-mail** ao comprador (confirmação e ingresso com QR): não existe, e os textos da página já o prometem.
3. **Asaas em produção:** chave, webhook homologado e remoção do `DEMO_MODE`.
4. **Juros do 12x:** `INSTALLMENT_12X_MONTHLY_RATE` (2,99% a.m.) é só referência. Confirmar com o financeiro.
5. **Revisão jurídica** dos textos padrão (`src/lib/legal-defaults.ts`) e **dados reais do vendedor** (CNPJ, endereço, contato) em Configurações, com links reais de Termos e Privacidade.
6. **Lugar marcado:** concluir as fases 2 e 3 dos Locais.
7. Fazer o merge da `feat/checkout-fase-1` na `main`.
8. Itens fora do escopo atual: cortesia (ingresso gratuito), perfis além de Admin, tela de auditoria, botão de estorno no backoffice (o estorno é feito no painel da Asaas) e conferência offline.
