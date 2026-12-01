# Nexo Geek — gerenciador de publicações

Painel editorial para transformar notícias de cultura geek em posts, carrosséis, Reels e artes para o Instagram. O fluxo é: **radar RSS → pauta → revisão → agenda → publicação**.

O projeto não publica nada sozinho por padrão. A publicação automática é opcional, exige uma conta profissional do Instagram e só acontece em pautas marcadas explicitamente para isso.

## Executar localmente

1. Instale dependências: `npm install`
2. Crie `.env` a partir de `.env.example` e preencha a `DATABASE_URL` do Neon.
3. Rode `npm run dev` e abra o endereço do Vite.
4. O servidor aplica as migrações do banco automaticamente na primeira chamada.

Se o banco já existia, nenhum dado é apagado: as colunas novas são adicionadas com `ADD COLUMN IF NOT EXISTS`.

## Deploy grátis no Koyeb

O Koyeb é a opção gratuita que mantém o serviço **sempre ligado**, sem dormir. Isso importa porque a fila de publicação roda dentro do processo: se o host hiberna, posts agendados atrasam.

Plano Free (Starter): 1 web service, 512 MB de RAM, 0.1 vCPU, 2 GB de disco, sem cartão de crédito. O build usa o `Dockerfile` do repositório.

1. Envie o repositório para o GitHub (o `.env` fica de fora).
2. Em [app.koyeb.com](https://app.koyeb.com), crie **Create Service → Web Service** e conecte o repositório.
3. Builder: **Dockerfile**. Instance: **Free**. Região: Frankfurt ou Washington, D.C. Port: **8000**. Health check: **/api/health**.
4. Em **Environment variables**, configure:
   ```env
   DATABASE_URL=postgresql://...
   INSTAGRAM_USER_ID=17841435850181820
   INSTAGRAM_ACCESS_TOKEN=...
   INSTAGRAM_GRAPH_VERSION=v23.0
   SYNC_INTERVAL_MINUTES=60
   SYNC_ON_START=true
   MEDIA_MAX_MB=20
   ```
   `PUBLIC_MEDIA_BASE_URL` pode ficar vazio: o Koyeb define `KOYEB_PUBLIC_DOMAIN` e o servidor monta `https://<domínio>` sozinho. Para domínio próprio, defina a URL completa.
5. Faça o deploy e abra `https://<app>.koyeb.app/api/health`. Confirme `instagram.configured: true` e `media.publishable: true`.

Observações do plano free: o build precisa caber em 512 MB de RAM (o `Dockerfile` usa duas etapas e instala só dependências de produção no runtime); se o cadastro oferecer o trial Pro, faça downgrade para **Starter** para não virar cobrança.

Alternativa: **Northflank Sandbox** também é sempre ligado e dá até US$ 20/mês de recursos, mas exige um meio de pagamento válido no cadastro. **Render Free** não serve aqui: além de dormir após 15 minutos, o limite mensal da sua conta já foi atingido.

## Deploy no Railway (pago)

O Railway Free dá só US$ 1/mês de crédito e dorme após 5–10 minutos, então na prática o Railway só serve no plano **Hobby (US$ 5/mês)**. O `railway.json` já está pronto:

1. **New Project → Deploy from GitHub Repo** e escolha o repositório.
2. O `railway.json` define `npm run build` e `npm start`. O build gera `dist/` e o Express serve o painel na mesma origem da API.
3. Configure as mesmas variáveis acima. `PUBLIC_MEDIA_BASE_URL` pode ficar vazio: o Railway define `RAILWAY_PUBLIC_DOMAIN`.
4. Em **Settings → Networking**, gere o domínio público (`*.up.railway.app`).

Não é necessário volume: as mídias ficam no Neon. Se o frontend ficar em outro host, `PUBLIC_MEDIA_BASE_URL` precisa apontar para o servidor da API, porque `/media/:id` é servido por ele.

## O que já funciona

- **Radar de notícias** com 55 feeds RSS ativos de anime, games, cinema/séries, quadrinhos, tecnologia e cultura pop.
- **Sincronização automática** a cada 60 minutos enquanto o servidor estiver ligado (`SYNC_INTERVAL_MINUTES`).
- **Fila de manchetes** com filtros por categoria/fonte, imagem, resumo, link original e botão de arquivar.
- **Filtro de afinidade** que esconde por padrão assuntos fora do nicho (carros, imóveis, finanças, política, esportes), com opção de revelar todos.
- **Criação de pauta com origem vinculada**: a manchete vira pauta sem perder a fonte.
- **Estúdio de conteúdo** que gera manchete, legenda, hashtags, roteiro de Reel de 30s e prompt de capa.
- **Calendário editorial** por mês com pautas agendadas e publicadas.
- **Publicação automática opcional** pela Meta Graph API, com fila verificada a cada minuto.
- **Métricas internas** de produção por status, formato e categoria.
- **Modo IA opcional** via OpenRouter. Sem chave, o estúdio usa modelos locais de rascunho.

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

Preencha no `.env`:

```env
INSTAGRAM_USER_ID=...
INSTAGRAM_ACCESS_TOKEN=...
INSTAGRAM_GRAPH_VERSION=v23.0
PUBLIC_MEDIA_BASE_URL=https://seu-dominio-publico.com
MEDIA_MAX_MB=20
```

Requisitos da Meta:

- conta profissional (criador ou empresa) vinculada a uma página do Facebook;
- app com permissões de conteúdo e token de longa duração;
- imagem em URL pública HTTPS, sem login, ou vídeo MP4 público para Reels;
- `PUBLIC_MEDIA_BASE_URL` **não é a URL do Neon**: é a origem pública HTTPS deste servidor.

### Mídia no Neon

O Neon é um Postgres gerenciado. Ele guarda os bytes na tabela `media_files`, mas não expõe arquivos por HTTP. Quem serve a mídia é este projeto, pela rota pública `GET /media/:id` — pública de propósito, porque a Meta precisa baixar o arquivo sem autenticação.

Fluxo:

1. Na aba **Arte**, envie a imagem (JPG, PNG ou WebP até 8 MB) ou o vídeo do Reel (MP4/MOV).
2. O painel salva os bytes em `media_files` e grava no item o caminho relativo `/media/<id>.<ext>`.
3. A Meta exige URL absoluta. Defina `PUBLIC_MEDIA_BASE_URL` com a origem pública deste painel e reinicie o servidor.

Enquanto o painel rodar apenas em `localhost`, a Meta não alcança a mídia. Duas saídas:

- **Túnel HTTPS para testar:** instale o cloudflared (`winget install --id Cloudflare.cloudflared`), rode `cloudflared tunnel --url http://localhost:3001` e use a URL `https://...trycloudflare.com` em `PUBLIC_MEDIA_BASE_URL`.
- **Deploy de verdade:** publique o servidor no Koyeb (grátis, sempre ligado), Northflank, Railway ou uma VPS e use a origem HTTPS dele. Se o frontend ficar em outro host, `/media` precisa apontar para o servidor da API.

A rota guarda os arquivos no Postgres, o que é ótimo para capas. Para Reels grandes, prefira Cloudflare R2, Amazon S3 ou Supabase Storage e cole a URL pública. A rota `/media/:id` é pública por design: quem tiver o UUID consegue acessar o arquivo.

Sem essas variáveis o painel continua funcionando em **modo manual**: gera legenda e arte, mas a publicação é feita por você no Instagram.

A fila de publicação só envia pautas com status **Agendado**, com **publicar automaticamente** marcado e horário já vencido. Erros ficam registrados em `publish_error` e o item vai para **Falhou**, sem tentativa infinita.

## Geração com IA (opcional)

Sem chave, o estúdio gera rascunhos com modelos locais. Para usar um modelo de linguagem:

```env
OPENROUTER_API_KEY=...
OPENROUTER_EDITORIAL_MODEL=openai/gpt-4o-mini
```

O prompt proíbe inventar fatos e pede resposta em JSON. Se a IA falhar, o painel cai automaticamente no modelo local e avisa no estúdio.

## Segurança editorial

- RSS é descoberta de pauta, não texto final. Nunca copie o artigo inteiro.
- Confirme anúncios, datas e números na fonte primária antes de aprovar.
- Imagens de terceiros exigem licença ou autorização. Arte gerada por IA não pode imitar personagem, logo ou rosto protegido.
- O radar arquiva manchetes descartadas para não voltarem à fila.
- O filtro de afinidade oculta temas fora do nicho por padrão, mas não apaga nada: marque "Mostrar temas fora do nicho" para revisar tudo.
- Nada é publicado sem status agendado e, no caso de automação, sem a opção marcada manualmente.

## Estrutura útil

```text
server/config.mjs       origem pública (Koyeb, Railway ou PUBLIC_MEDIA_BASE_URL)
server/sources.mjs      catálogo de feeds e metadados
server/feeds.mjs        leitura e limpeza dos RSS
server/relevance.mjs    pontuação de afinidade das manchetes
server/repository.mjs   acesso ao Neon
server/migrate.mjs      migrações incrementais
server/studio.mjs       geração de copy, roteiro e prompt
server/media.mjs        upload e leitura das mídias no Neon
server/instagram.mjs    Graph API e publicação
src/components          radar, calendário, estúdio e métricas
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
