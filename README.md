# Nexo Geek — Painel editorial

Protótipo local para organizar pautas, revisão e agenda de uma página de cultura geek. Nenhuma conta é conectada e não há publicação em redes sociais.

## Executar localmente

1. Instale dependências: `npm install`
2. Inicie o painel e a central de fontes juntos: `npm run dev`
3. Abra o endereço exibido no navegador.

## O que funciona

- visualização do fluxo editorial por status, persistido no Neon;
- criação, edição e avanço de pautas entre rascunho, revisão, aprovação e agenda;
- atualização manual dos RSS da Crunchyroll News e OtakuPT, com as manchetes registradas no Neon;
- criação de pauta de notícia a partir de uma manchete, preservando o vínculo com a origem;
- plano de produção para Reels narrados por IA, sem apresentar uma pessoa.

As manchetes dos feeds são lidas sob demanda, registradas como referência editorial e nunca são publicadas automaticamente. A publicação no Instagram continua fora do escopo até uma autorização explícita.

## Preparar o Neon

1. Crie `.env` a partir de `.env.example` e inclua a sua `DATABASE_URL`.
2. Execute o conteúdo de `database/schema.sql` no console SQL do Neon.
3. Reinicie `npm run dev`; `http://localhost:3001/api/health` mostrará se o banco foi configurado.

O banco recebe pautas e manchetes de referência, mas não armazena tokens de redes sociais nem publica conteúdo.
