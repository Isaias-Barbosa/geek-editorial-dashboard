# Nexo Geek — gerenciador de publicações

Painel editorial para transformar notícias de cultura geek em posts, carrosséis, Reels e artes para o Instagram. O fluxo é: **radar RSS → pauta → revisão → agenda → publicação**.

O projeto separa três formas de produção: **Publicações manuais** (criar vários posts e agendar em lote), **Criação com IA** (gerar manchete, legenda, roteiro e prompt, revisar e agendar) e **Radar/Pautas** (transformar notícias em conteúdo). A página **Configurações** conecta o Instagram, mostra o status técnico e explica o sistema para quem compra o projeto.

O projeto não publica nada sozinho por padrão. A publicação automática é opcional, exige uma conta profissional do Instagram e só acontece em pautas marcadas explicitamente para isso. A automação de criação também é opcional e **só gera rascunhos para revisão**, sem agendar nem publicar. Credenciais do Instagram, Neon, OpenRouter e R2 ficam no servidor e nunca são enviadas ao navegador em claro.

## Experiência do painel

A interface usa uma paleta de alto contraste (lima elétrico, ciano, coral e violeta) sobre fundo escuro com gradientes suaves, cartões translúcidos e estados de foco animados. Além do fluxo editorial, inclui:

- **Paleta de comandos (`Ctrl+K` / `⌘K`)**: navegue entre páginas, crie pauta, sincronize feeds, entre no modo foco ou abra uma pauta recente sem sair do teclado.
- **Modo foco (`Ctrl+B`)**: recolhe a barra lateral para escrever e revisar com mais espaço.
- **Pulso do dia**: resumo de publicações, itens em produção, agenda, novidades no radar e estado da conexão com o Instagram.
- **Prontidão do post**: pontuação de 0 a 100% no cartão da pauta e no estúdio, com o próximo passo sugerido (headline, legenda, hashtags, mídia, roteiro, fontes e agendamento).
- **Status real do Instagram**: o botão *Testar conexão* em Configurações valida o token e a conta ao vivo pela Graph API.
- **Prévia no celular**: na aba **Preview** do estúdio, você vê legenda, carrossel navegável (com contador e dots), Reel e uma checagem rápida dos limites da Meta antes de publicar.
- **Melhor horário sugerido**: calculado a partir das publicações reais do histórico (hora, bloco de 15 minutos e dia da semana), com botão **Aplicar** no estúdio, nas páginas de criação e no Pulso do dia.
- **Rascunhos do radar**: cria rascunhos a partir das manchetes mais relevantes, manualmente ou uma vez por dia, sempre para revisão humana.

## Executar localmente

1. Instale dependências: `npm install`
2. Crie `.env` a partir de `.env.example` e preencha a `DATABASE_URL` do Neon.
3. Rode `npm run dev` e abra o endereço do Vite.
4. O servidor aplica as migrações do banco automaticamente na primeira chamada.

Se o banco já existia, nenhum dado é apagado: as colunas novas são adicionadas com `ADD COLUMN IF NOT EXISTS`.

## Deploy grátis no Render

O Render Free não pede cartão e dá 750 horas de instância por workspace por mês, renovadas no dia 1. O `render.yaml` do repositório cria o serviço já configurado.

1. Envie o repositório para o GitHub (o `.env` fica de fora).
2. Em [dashboard.render.com](https://dashboard.render.com): **New → Blueprint**, conecte o repositório e aplique o `render.yaml`.
3. Preencha os segredos `DATABASE_URL` e `INSTAGRAM_ACCESS_TOKEN` quando o Render pedir. O restante já vem do blueprint. As variáveis do Supabase e do Cloudflare R2 são opcionais: sem elas, vídeos ficam no Neon com limite de 20 MB.
4. Faça o deploy e abra `https://<serviço>.onrender.com/api/health`. Confirme `instagram.configured: true`, `media.publishable: true` e, se configurou armazenamento externo, `media.supabase.configured: true` ou `media.r2.configured: true`.

`PUBLIC_MEDIA_BASE_URL` pode ficar vazio: o Render define `RENDER_EXTERNAL_URL` e o servidor usa essa origem HTTPS automaticamente.

**Limite importante:** o serviço free dorme após 15 minutos sem tráfego, e a fila de publicação roda dentro do processo. Para posts agendados saírem na hora, mantenha o serviço acordado com um ping externo gratuito (ex.: [cron-job.org](https://cron-job.org) a cada 10 minutos em `/api/health`). Um serviço ligado 24/7 consome ~744 h em dezembro, então o ping cabe nas 750 h — mas só se o workspace não tiver outros serviços free consumindo a mesma cota. Se tiver, limite o ping ao horário em que você publica.

## Northflank Sandbox (sempre ligado, exige cartão)

Se você precisa de publicação no horário exato e não quer depender de ping, o Sandbox do Northflank é gratuito e **não dorme**: 2 serviços, 1 banco e até US$ 20/mês de recursos. A contrapartida é exigir um meio de pagamento válido no cadastro, sem cobrança dentro do limite.

1. Em [app.northflank.com](https://app.northflank.com): **Create → Service → Build from repository**.
2. Build type: **Dockerfile**. Port: **8000**. Health check: **/api/health**.
3. Configure as variáveis abaixo. `PUBLIC_MEDIA_BASE_URL` pode ficar vazio se você usar um domínio público do Northflank; caso contrário, cole a URL HTTPS completa.
4. Faça o deploy e confira `/api/health`.

## Koyeb (não tem mais plano grátis)

O Koyeb encerrou o plano Starter para novas contas depois da aquisição pela Mistral AI (fevereiro de 2026): hoje o cadastro novo exige plano pago. O `Dockerfile` continua compatível caso você já tenha uma organização antiga no plano free.

## Deploy no Railway (pago)

O Railway Free dá só US$ 1/mês de crédito e dorme após 5–10 minutos, então na prática o Railway só serve no plano **Hobby (US$ 5/mês)**. O `railway.json` já está pronto:

1. **New Project → Deploy from GitHub Repo** e escolha o repositório.
2. O `railway.json` define `npm run build` e `npm start`. O build gera `dist/` e o Express serve o painel na mesma origem da API.
3. Configure as mesmas variáveis acima. `PUBLIC_MEDIA_BASE_URL` pode ficar vazio: o Railway define `RAILWAY_PUBLIC_DOMAIN`.
4. Em **Settings → Networking**, gere o domínio público (`*.up.railway.app`).

Não é necessário volume: os dados ficam no Neon e os vídeos de Reels podem ir para o Supabase Storage ou o Cloudflare R2. Se o frontend ficar em outro host, `PUBLIC_MEDIA_BASE_URL` precisa apontar para o servidor da API, porque `/media/:id` é servido por ele.

## White-label (novo)

O painel agora é configurável por página. Em **Configurações → Perfil editorial** você define:

- **Tipo de página**: preset pronto (`Cultura geek`, `Gatos`, `Carros`) ou `Personalizado`.
- **Nome da página** e **@handle**: mudam a marca na sidebar, no preview do Instagram, no editor de arte e nos prompts da IA.
- **Tópicos/palavras-chave**: alimentam o radar (Google News RSS) e o filtro de afinidade.
- **Exclusões**: removem assuntos indesejados do radar.
- **Feeds RSS personalizados**: uma linha por feed (`Nome | https://...`).

Ao salvar, o backend grava o perfil em `app_settings` (`editorial_profile`), atualiza as fontes ativas, reavalia os scores das manchetes existentes e dispara uma sincronização em background. Pautas e publicações antigas não são apagadas; fontes do nicho anterior são desativadas.

API:

- `GET /api/editorial` — perfil atual + presets.
- `PUT /api/editorial` — salva o perfil e reaplica o nicho.

Env opcional (bootstrap do perfil padrão):

```env
EDITORIAL_NICHE=geek   # geek | cats | cars | custom
EDITORIAL_BRAND_NAME=Minha Página
```

## O que já funciona

- **Radar de notícias** com 55 feeds RSS ativos de anime, games, cinema/séries, quadrinhos, tecnologia e cultura pop.
- **Sincronização automática** a cada 60 minutos enquanto o servidor estiver ligado (`SYNC_INTERVAL_MINUTES`).
- **Fila de manchetes** com filtros por categoria/fonte, imagem, resumo, link original e botão de arquivar.
- **Filtro de afinidade** que esconde por padrão assuntos fora do nicho (carros, imóveis, finanças, política, esportes), com opção de revelar todos.
- **Criação de pauta com origem vinculada**: a manchete vira pauta sem perder a fonte.
- **Editor de arte embutido**: monte capas e carrosséis com texto, formas, imagens e até 10 páginas. O documento editável fica salvo no Neon e o PNG/JPG final entra no post.
- **Publicações manuais em lote**: página dedicada para escrever vários posts, montar carrosséis e deixar todos agendados de uma vez.
- **Criação com IA em página própria**: tema + ângulo geram manchete, legenda, hashtags, roteiro e prompt de arte; o resultado é editável e pode ser agendado na hora.
- **Estúdio de conteúdo** que gera manchete, legenda, hashtags, roteiro de Reel de 30s e prompt de capa.
- **Gerador de pautas sem RSS** com abas de curiosidades e comparativos. O comparativo produz critérios, veredito, slides de carrossel, legenda e roteiro de Reel, com seeds locais e IA opcional.
- **Calendário editorial** por mês com pautas agendadas e publicadas.
- **Carrossel no Instagram** com até 10 imagens por post, usando contêineres filhos da Graph API.
- **Página de configurações** com ID, token mascarado, versão da Graph API, status do armazenamento e explicação do fluxo de venda.
- **Publicação automática opcional** pela Meta Graph API, com fila verificada a cada minuto e reserva atômica no banco para não publicar o mesmo post duas vezes.
- **Prévia mobile e sugestão de horário** no estúdio e nas páginas de criação, além de limites de legenda validados antes do envio.
- **Rascunhos automáticos do radar** (opcional), com IA ou modelo local, sem agendar nem publicar nada sozinho.
- **Armazenamento de vídeos no Supabase Storage ou Cloudflare R2** e limpeza diária de vídeos publicados e mídias órfãs.
- **Métricas internas** de produção por status, formato e categoria, além do status de armazenamento e limpeza.
- **Exclusão segura de pautas**: remova uma pauta pelo painel de detalhe ou todas as não publicadas de uma vez; itens já publicados ficam protegidos.
- **Modo IA opcional** via OpenRouter. Sem chave, o estúdio e os geradores usam modelos locais de rascunho.

## Fontes RSS incluídas

| Categoria | Fontes |
| --- | --- |
| Anime e mangá | Crunchyroll News, OtakuPT, ANMTV, Anime News Network, Intoxianime, JBox, Anime United, Suco de Mangá |
| Games | IGN Brasil, Arkade, Critical Hits, TheGamer, GameSpot, Polygon, Kotaku, Eurogamer, VGC, Gematsu, Nintendo Life, Push Square, PC Gamer, GamesRadar+, Siliconera, Nintendo Everything, PlayStation Blog, Xbox Wire |
| Cinema e séries | Collider, Screen Rant, Deadline, Variety, Den of Geek, Bloody Disgusting, CinePOP, Rotten Tomatoes Editorial, Letterboxd Journal |
| Quadrinhos | CBR, ComicBook.com, Bleeding Cool, The Beat, Universo HQ |
| Tecnologia | The Verge, Ars Technica, Wired, Tecnoblog, Canaltech, Olhar Digital, Meio Bit, Adrenaline, Showmetech, TudoCelular |
| Cultura pop | Legião dos Heróis, Geek Pop News, Mundo Conectado, Tor.com, Dicebreaker |
| Fontes primárias | PlayStation Blog e Xbox Wire estão marcados como fonte primária; comunicados manuais entram pelo catálogo |

Os feeds foram verificados em 01/12/2026. Para checar de novo:

```sh
npm run feeds:check
```

O catálogo fica em `server/sources.mjs`. Para adicionar uma fonte, copie um bloco e informe `id`, `name`, `category`, `feedUrl`, `website`, `language`, `region` e `note`.

## Publicação no Instagram

A conta pode ser conectada de duas formas:

1. **Pelo painel**, em **Configurações**: salve o ID numérico, o token de longa duração e a versão da Graph API. Esses valores ficam em `app_settings` no Neon e têm prioridade sobre o `.env`.
2. **Por variáveis de ambiente**, como fallback para deploys automatizados.

```env
INSTAGRAM_USER_ID=...
INSTAGRAM_ACCESS_TOKEN=...
INSTAGRAM_GRAPH_VERSION=v23.0
PUBLIC_MEDIA_BASE_URL=https://seu-dominio-publico.com
MEDIA_MAX_MB=100
```

O `GET /api/settings` devolve o token apenas mascarado (`instagramAccessTokenMasked`). O token em claro nunca é enviado ao navegador e só é usado pelo servidor nas chamadas à Meta. No painel, deixe o campo de token em branco para manter o valor atual.

O Supabase Storage (grátis, sem cartão) ou o R2 são opcionais, mas recomendados para Reels. As variáveis estão na seção de armazenamento acima.

Requisitos da Meta:

- conta profissional (criador ou empresa) vinculada a uma página do Facebook;
- app com permissões de conteúdo e token de longa duração;
- imagem em URL pública HTTPS, sem login, ou vídeo MP4 público para Reels;
- `PUBLIC_MEDIA_BASE_URL` **não é a URL do Neon**: é a origem pública HTTPS deste servidor. Em Render, Railway e Northflank o servidor detecta a origem automaticamente.

### Carrossel com várias imagens

O campo legado `image_url` continua existindo, e a lista fica em `image_urls` (`JSONB`). Na aba **Arte** do estúdio, ou nas páginas de publicação manual/IA, você pode:

- abrir o **editor de arte** e montar as páginas dentro do painel;
- colar URLs públicas HTTPS;
- enviar várias imagens do computador;
- remover e reordenar a lista até 10 imagens.

Com uma imagem, a publicação sai como `IMAGE`. Com duas ou mais, o servidor cria um contêiner filho `IMAGE` para cada slide com `is_carousel_item: 'true'` e um contêiner pai `CAROUSEL` com `children` e a legenda apenas no pai. O limite do Instagram é de 10 imagens por carrossel; o painel valida isso antes de chamar a Meta.

Antes de enviar qualquer mídia, o servidor valida a legenda contra os limites da Meta (**2200 caracteres**, **30 hashtags** e **20 marcações `@`**) e exige URL pública HTTPS: hosts locais, privados, link-local (`169.254.169.254`), IPv6 loopback/ULA/link-local e `.internal` são bloqueados.

A fila de publicação usa uma reserva atômica (`publish_claimed_at` + `FOR UPDATE SKIP LOCKED`) e uma trava single-flight no processo. Assim, dois ticks do intervalo ou duas réplicas do serviço nunca publicam a mesma pauta duas vezes; a publicação manual também devolve `409 publish_in_progress` se a pauta já estiver em envio.

### Editor de arte

O editor usa **react-konva** (licença MIT) e abre em tela cheia pela aba **Arte** da pauta, por **Publicações manuais** ou por **Criação com IA**. Ele oferece:

- formatos feed 4:5 (1080 × 1350), quadrado e story, com zoom e ajuste à tela;
- textos com fontes variadas (Manrope, Space Grotesk, Bebas Neue, Playfair Display e DM Mono), tamanho, estilo, espaçamento entre letras, altura de linha, caixa alta, sublinhado/riscado, contorno, sombra e alinhamento;
- retângulos, elipses, triângulos, losangos, estrelas, linhas, setas e anéis, com preenchimento, contorno, cantos arredondados, número de pontas e miolo ajustável;
- imagens com encaixe cobrir/conter/esticar, cantos arredondados, espelhamento horizontal/vertical e imagem de fundo;
- fundo sólido ou gradiente linear com ângulo ajustável;
- modelos prontos de capa, split, lista e citação;
- camadas com renomear, bloquear, ocultar, trazer à frente, enviar ao fundo e reordenar;
- guias magnéticas, grade, alinhamento à página e campos numéricos de posição e tamanho;
- atalhos de teclado: `Ctrl+Z`/`Ctrl+Shift+Z` (desfazer/refazer), `Ctrl+D` (duplicar), `Delete` (excluir), setas (mover) e `Ctrl+Enter` (salvar arte);
- até 10 páginas, exportadas como PNG (ou JPG quando o PNG passa do limite) e enviadas automaticamente para o post.

Os recursos foram inspirados em editores open-source com licença permissiva, especialmente o [Canvix](https://github.com/mir-ashiq/canvix) (MIT, React + Konva). A implementação continua própria, na mesma stack e sem adicionar dependências pesadas.

O estado editável do canvas é salvo em `art_document` (`JSONB`) com limite de 10 páginas e 150 objetos por página. O arquivo final continua sendo servido por `/media/:id` e a lista `imageUrls` é a fonte usada pelo Instagram. Imagens externas sem CORS podem bloquear a exportação; nesse caso, envie o arquivo pelo próprio editor. O Canva oficial não é embutido porque a API/deep link não oferece um editor editável gratuito dentro de outro produto.

### Armazenamento de mídia: Neon + Supabase ou R2

O Neon continua sendo o banco editorial (pautas, fontes, radar, agenda). Para mídia, a divisão é:

| Arquivo | Onde fica | Limite padrão |
| --- | --- | --- |
| Imagens do post/carrossel (JPG, PNG, WebP) | Neon (`media_files.data`) | 8 MB por imagem, até 10 imagens |
| Vídeo de Reel (MP4, MOV) | Supabase Storage ou Cloudflare R2 | 50 MB com Supabase; 100 MB com R2; 20 MB sem nenhum |

A ordem de preferência para vídeos é **R2 → Supabase → Neon**. Se você configurar apenas o Supabase, os vídeos vão para lá e o Neon fica livre para o conteúdo editorial. O upload continua sendo feito pela aba **Arte** do painel: o navegador envia o arquivo para a API, a API envia ao provedor e grava a URL pública na pauta. A service role key do Supabase nunca é enviada ao navegador.

Os bytes de imagem são servidos por este projeto em `GET /media/:id`. Vídeos no Supabase/R2 usam a URL pública direta do bucket e `/media/:id` responde com `302` para ela. A rota é pública de propósito, porque a Meta precisa baixar o arquivo sem autenticação.

#### Configurar o Supabase Storage (grátis, sem cartão)

1. Crie um projeto em [supabase.com](https://supabase.com) e abra **Project Settings → API Keys**.
2. Copie a **Project URL** e a **secret key** (`sb_secret_...`, antiga `service_role`). Não use a publishable/anon key: ela começa com `sb_publishable_` e não tem permissão para criar bucket nem enviar arquivos.
3. Preencha no `.env` (ou no Render):

```env
SUPABASE_URL=https://seu-projeto.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
SUPABASE_STORAGE_BUCKET=media
# Opcional: URL pública customizada do bucket
SUPABASE_PUBLIC_BASE_URL=
```

4. Rode `npm run storage:setup` uma vez. O script cria o bucket `media` e o deixa público. Se preferir, crie o bucket manualmente em **Storage** e marque **Public bucket**.
5. Na aba **Arte** da pauta, envie o vídeo. O painel envia ao Supabase e grava a URL pública no item.

O bucket precisa ser público para a Meta baixar o MP4 sem token. A service role key fica só no servidor. O plano gratuito do Supabase inclui 1 GB de armazenamento; para Reels de até 50 MB, isso cobre dezenas de vídeos.

#### Configurar o Cloudflare R2 (opcional)

1. No painel da Cloudflare, abra **R2 → Create bucket** e dê um nome (ex.: `nexo-geek-media`).
2. Em **Settings → Public access**, habilite o domínio `r2.dev` ou conecte um domínio próprio.
3. Em **Manage R2 API Tokens**, crie um token com permissão **Object Read & Write** para esse bucket.
4. Preencha no `.env` (ou no Render):

```env
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=nexo-geek-media
R2_PUBLIC_BASE_URL=https://pub-xxxxxxxx.r2.dev
# Opcionais
R2_ENDPOINT=
R2_REGION=auto
```

O plano gratuito do R2 inclui 10 GB de armazenamento e não cobra egress, então a Meta pode baixar o Reel sem custo por download. `MEDIA_MAX_MB=100` já vem no `render.yaml`; imagens continuam limitadas a 8 MB.

Fluxo de publicação de um Reel:

1. Gere o vídeo no VUZA (Colab) e baixe o MP4.
2. Na aba **Arte** da pauta, envie o vídeo. O painel guarda o arquivo no Supabase/R2 e grava no item a URL pública.
3. Revise legenda, capa e roteiro; aprove e agende ou publique manualmente.
4. A Meta baixa o MP4 durante a publicação e guarda a cópia dela. Depois disso, a limpeza diária pode remover o arquivo do Supabase/R2.

Enquanto o painel rodar apenas em `localhost`, imagens no Neon não são alcançáveis pela Meta. Para testar, use um túnel HTTPS (`cloudflared tunnel --url http://localhost:3001`) em `PUBLIC_MEDIA_BASE_URL` ou faça o deploy. Vídeos no Supabase/R2 já têm URL pública independente do painel.

#### Limpeza automática

Uma verificação roda a cada hora enquanto o servidor estiver acordado e executa no máximo uma limpeza a cada `MEDIA_CLEANUP_INTERVAL_HOURS` (padrão: 24h). O estado fica em `app_settings`, então reinícios não disparam limpezas duplicadas.

- **Vídeos publicados:** remove o arquivo do Supabase/R2/Neon quando a pauta está `published` há mais de `MEDIA_CLEANUP_AFTER_HOURS` (padrão: 24h) e nenhuma outra pauta usa a mesma mídia. A cópia oficial já está no Instagram.
- **Mídias órfãs:** remove arquivos sem pauta ou asset apontando para eles depois de `MEDIA_ORPHAN_DAYS` dias (padrão: 7).
- **Manual:** na aba **Métricas**, use **Verificar e limpar agora**; a API também expõe `GET /api/maintenance` e `POST /api/maintenance/cleanup`.
- **Desligar:** `MEDIA_CLEANUP_ENABLED=false`.

Sem as variáveis do Instagram, o painel continua funcionando em **modo manual**: gera legenda e arte, mas a publicação é feita por você no Instagram.

A fila de publicação só envia pautas com status **Agendado**, com **publicar automaticamente** marcado e horário já vencido. Erros ficam registrados em `publish_error` e o item vai para **Falhou**, sem tentativa infinita.

## Páginas de produção

### Publicações manuais

A página **Publicações manuais** é um construtor de lote. Para cada post, informe título interno, formato, briefing, legenda, hashtags, imagens do carrossel (ou vídeo do Reel), data/hora e se a publicação é automática. O botão **Abrir editor de arte** monta o carrossel dentro do painel sem sair da página. Clique em **Adicionar à fila** para montar vários posts e depois em **Criar e agendar** para salvar todos de uma vez.

O lote é local até você salvar; nada é publicado no Instagram sem revisão e sem a opção de automação marcada. Depois de salvar, cada pauta fica com status **Agendado** e pode ser aberta no estúdio para ajustar mídia, copy ou horário.

### Criação com IA

A página **Criação com IA** recebe um tema, um ângulo opcional e o formato. A API `POST /api/ai/generate` monta manchete, legenda, hashtags, roteiro de Reel e prompt de arte usando o OpenRouter quando configurado, com fallback para o modelo local. O rascunho fica editável na própria página; você pode abrir o **editor de arte** com a manchete preenchida, escolher o horário e criar a pauta agendada.

A IA não publica sozinha: ela só gera uma sugestão. A revisão de fatos, direitos de imagem e tom continua obrigatória.

## Automação de criação (opcional)

O card **Rascunhos do radar** em Configurações liga a criação automática de pautas a partir das manchetes mais relevantes do radar, uma vez por dia. Ela cria **apenas rascunhos** (status `draft`), com manchete, legenda, hashtags, roteiro e prompt de arte preenchidos pela IA (ou pelo modelo local), e **nunca agenda nem publica**. Você revisa e aprova cada pauta normalmente.

- Padrão: **desligada**. Limite padrão de 2 rascunhos por dia (ajustável de 1 a 5 no painel).
- Variáveis de ambiente opcionais para o padrão inicial: `AUTO_DRAFT_ENABLED=true` e `AUTO_DRAFT_LIMIT=2` (as configurações salvas no painel têm prioridade).
- Botão **✧ Rascunhos do radar** no cabeçalho e no Pulso do dia, comando na paleta `Ctrl+K` e botão **Gerar agora** em Configurações para executar sob demanda.
- APIs: `GET /api/automation`, `PUT /api/automation` (`enabled`, `limit`, `withAi`) e `POST /api/automation/radar-drafts`.

## Geração com IA (opcional)

Sem chave, o estúdio gera rascunhos com modelos locais. Para usar um modelo de linguagem:

```env
OPENROUTER_API_KEY=...
OPENROUTER_EDITORIAL_MODEL=openai/gpt-4o-mini
```

O prompt proíbe inventar fatos e pede resposta em JSON. Se a IA falhar, o painel cai automaticamente no modelo local e avisa no estúdio.

## Gerador de comparativos

Na home, a aba **Comparativos** pede categoria, lado A e lado B. O resultado inclui:

- manchete e resumo;
- 4 a 6 critérios com avaliação dos dois lados e vencedor por critério;
- veredito por perfil de público;
- legenda, hashtags, slides de carrossel e roteiro de Reel de 30s;
- prompt de capa em split screen.

Sem `OPENROUTER_API_KEY`, o gerador usa seeds locais para pares populares (PlayStation 5 x Xbox Series X, Naruto x One Piece, Marvel x DC) e um modelo estrutural para qualquer outro par. Com a chave, o OpenRouter preenche os critérios com texto editorial; se a IA falhar, o painel cai no modelo local e avisa. A API é `POST /api/comparison` com `{ "category": "anime", "left": "...", "right": "..." }`.

Nada é publicado automaticamente a partir do gerador: ele cria uma pauta em **Rascunho** para revisão humana.

## Excluir pautas

Cada pauta aberta no painel de detalhe tem o botão **Excluir pauta**, disponível em qualquer status exceto **Publicado**. No cabeçalho do fluxo, **Remover não publicadas** apaga de uma vez todos os rascunhos, falhas, itens em revisão, aprovados e agendados.

- Pautas publicadas nunca são removidas: o painel mostra o selo **Publicado ✓** e o servidor responde `409` se alguém tentar excluir pela API.
- A exclusão em lote usa `DELETE /api/content/unpublished` e a individual usa `DELETE /api/content/:contentId`; ambas confirmam a ação antes de apagar.
- As origens vinculadas são removidas em cascata. Arquivos de mídia órfãos continuam sendo limpos pela manutenção diária descrita abaixo.

## Segurança editorial

- RSS é descoberta de pauta, não texto final. Nunca copie o artigo inteiro.
- Confirme anúncios, datas e números na fonte primária antes de aprovar.
- Imagens de terceiros exigem licença ou autorização. Arte gerada por IA não pode imitar personagem, logo ou rosto protegido.
- O radar arquiva manchetes descartadas para não voltarem à fila.
- O filtro de afinidade oculta temas fora do nicho por padrão, mas não apaga nada: marque "Mostrar temas fora do nicho" para revisar tudo.
- Nada é publicado sem status agendado e, no caso de automação, sem a opção marcada manualmente.

## Estrutura útil

```text
server/config.mjs       origem pública (Render, Northflank, Railway ou PUBLIC_MEDIA_BASE_URL)
server/sources.mjs      catálogo de feeds e metadados
server/feeds.mjs        leitura e limpeza dos RSS
server/relevance.mjs    pontuação de afinidade das manchetes
server/repository.mjs   acesso ao Neon
server/migrate.mjs      migrações incrementais
server/studio.mjs       geração de copy, roteiro, curiosidades e comparativos
server/media.mjs        upload e leitura de imagens no Neon e vídeos no Supabase/R2
server/storage.mjs      clientes do Supabase Storage e do Cloudflare R2
scripts/setup-supabase-storage.mjs  cria o bucket público de vídeos no Supabase
server/maintenance.mjs  limpeza diária de vídeos publicados e órfãos
server/settings.mjs     configurações editáveis do Instagram (token mascarado)
server/automation.mjs   rascunhos automáticos do radar (apenas rascunhos)
server/instagram.mjs    Graph API, carrossel, limites e publicação
src/suggestion.ts       melhor horário a partir do histórico de publicações
src/components          radar, calendário, estúdio, preview mobile, publicações manuais, IA, editor de arte, configurações e métricas
database/schema.sql     instalação limpa do banco
scripts/check-feeds.mjs diagnóstico dos feeds
scripts/backfill-relevance.mjs recalcula a afinidade das manchetes antigas
```

## Comandos

```sh
npm run dev         # painel + servidor
npm run build       # checagem TypeScript + build
npm run feeds:check # testa todos os feeds RSS
npm run radar:backfill # recalcula a afinidade das manchetes já salvas
```

### `npm run preview` e os 404 em `/api`

O comando `npm run preview` serve **só o build estático**. Se a API Express não estiver rodando em `http://localhost:3001`, todas as chamadas `/api/*` respondem `404` e o painel cai em modo manual, sem carregar pautas nem status do Instagram. O `vite.config.ts` já encaminha `/api` e `/media` do preview para a porta 3001, mas o servidor precisa estar ligado:

```sh
npm run server      # em um terminal
npm run preview     # em outro; abre em http://localhost:4173
```

Para reproduzir a produção em um único endereço, use `npm run build && npm start` e abra `http://localhost:3001`.

### Testar a conexão do Instagram

O status `/api/instagram` só confirma que as variáveis existem. Para saber se a Meta realmente aceita o token, use o botão **Testar conexão** em Configurações ou a rota `GET /api/instagram/verify`. Ela consulta `GET /{ig-user-id}?fields=username,account_type,media_count` e a cota de publicação, devolvendo a conta, o tipo (comercial/criador) e a causa do erro em português: token expirado, ID errado, permissão faltando, app em modo de desenvolvimento ou limite de chamadas.

O endpoint nunca devolve o token; ele só informa a origem (`environment` ou `database`).
