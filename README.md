# Open GEO · geo-markdown

**Sirva HTML para navegadores e Markdown para agentes de IA na mesma URL do seu site Next.js.**

Quando um agente de IA lê o HTML de um guia, ele precisa separar as instruções dos menus, formulários e scripts. O `geo-markdown` extrai o conteúdo principal da página e preserva títulos, listas, exemplos de código e links. Você pode atualizar o site sem manter uma cópia em Markdown de cada página.

| Pedido para `/docs/instalacao` | O que o site entrega |
| --- | --- |
| Navegador com `Accept: text/html` | Página completa, com o layout e a navegação do site |
| Agente com `Accept: text/markdown` | Conteúdo do guia em Markdown, pronto para leitura |

O Open GEO ajuda na parte técnica de **GEO (Generative Engine Optimization)** ao facilitar a leitura de documentação, artigos e outras páginas públicas por sistemas de IA. Oferecer Markdown não garante indexação ou citações.

[Documentação](https://marcioscf.github.io/open-geo/) · [Exemplo Next.js](examples/next) · [Exemplo Cloudflare](examples/cloudflare) · [Skills de HTML para GEO](skills)

## Teste o exemplo localmente

Use **Node.js 22.12 ou superior**, npm e Git.

```sh
git clone https://github.com/marcioscf/open-geo.git
cd open-geo
npm ci
npm run build
npm run dev --workspace examples/next
```

Abra [localhost:3000](http://localhost:3000/) no navegador. Em outro terminal, compare os dois formatos da mesma página.

```sh
curl -I -H 'Accept: text/html' http://localhost:3000/
curl -i -H 'Accept: text/markdown' http://localhost:3000/
```

A primeira resposta indica `Content-Type: text/html`. Na segunda, procure `Content-Type: text/markdown` e confira as primeiras linhas geradas a partir do HTML.

```md
# Exemplo de negociação de Markdown

Esta página é renderizada pelo servidor. O Markdown é gerado no primeiro pedido.
```

Para ver uma versão escrita à mão, peça o [manual do exemplo](examples/next/public/geo-markdown/docs/manual/index.md).

```sh
curl -sS -H 'Accept: text/markdown' http://localhost:3000/docs/manual
```

## Instale no seu projeto Next.js

O pacote `geo-markdown` ainda não está publicado no registro do npm. Use `npm pack` para gerar o pacote localmente. Os passos abaixo usam **Next.js 16 com App Router** e um servidor Node.js com disco gravável.

### 1. Gere e instale o pacote

Com o repositório clonado e as dependências instaladas como no exemplo acima, pare o servidor com Ctrl+C. Na raiz de `open-geo`, substitua `../meu-app` pelo caminho do seu projeto.

```sh
npm pack --pack-destination ../meu-app
cd ../meu-app
npm install ./geo-markdown-0.1.0.tgz
```

Se o build rodar em outra máquina, inclua o arquivo `.tgz` junto com o `package.json` e o `package-lock.json` do app.

### 2. Escolha as páginas públicas

Crie `geo.config.ts` ao lado da pasta `app`. Neste exemplo, `/`, `/docs` e todas as subpáginas de `/docs` oferecem Markdown.

```ts
// geo.config.ts
import type { MarkdownOptions } from 'geo-markdown';

export const options = {
  origin: process.env.GEO_ORIGIN ?? 'http://localhost:3000',
  routes: ['/', '/docs/**'],
} satisfies MarkdownOptions;
```

Em produção, defina `GEO_ORIGIN` com a origem pública do site, como `https://exemplo.com`. Escolha apenas páginas com o mesmo conteúdo para todos. Pedidos com cookies, cabeçalho `Authorization` ou parâmetros de consulta seguem o fluxo normal do app.

### 3. Configure o Proxy do Next.js

Adicione `skipProxyUrlNormalize: true` ao objeto de configuração em `next.config.ts` ou `next.config.mjs`. Crie `proxy.ts` ao lado de `geo.config.ts` para selecionar o formato pelo cabeçalho `Accept`.

```ts
// proxy.ts
import { createNextMarkdownProxy } from 'geo-markdown/next';
import { options } from './geo.config';

export const proxy = createNextMarkdownProxy(options);
export const config = { matcher: ['/((?!_next(?:/|$)|api(?:/|$)).*)'] };
```

### 4. Crie a rota de conversão e teste

```ts
// app/geo-markdown-internal/render/route.ts
import { createNextMarkdownRoute } from 'geo-markdown/next';
import { createFileStore } from 'geo-markdown/storage/fs';
import { options } from '../../../geo.config';

const handlers = createNextMarkdownRoute(options, {
  store: createFileStore(process.env.GEO_CACHE_DIR),
});

export const GET = handlers.GET;
export const HEAD = handlers.HEAD;
```

Inicie seu app com `npm run dev`. Em outro terminal, confira se a resposta contém o título e o texto da **sua** página inicial.

```sh
curl -i -H 'Accept: text/markdown' http://localhost:3000/
```

## De onde vem o Markdown?

Para páginas renderizadas no servidor, o pacote busca o conteúdo nesta ordem.

1. **Arquivo escrito à mão.** Para controlar a resposta de `/docs/instalacao`, crie `public/geo-markdown/docs/instalacao/index.md`. Para `/`, use `public/geo-markdown/index.md`.
2. **Cache.** Uma conversão válida é reutilizada por 15 minutos por padrão. No Node.js, os arquivos ficam em `.geo-markdown/cache`.
3. **HTML da página.** O conversor procura `<main>`, depois `<article>` e, por último, `<body>`. Remove menus de navegação, scripts e formulários, transforma links relativos em absolutos e devolve o Markdown na hora.

Se o HTML vier com `Cache-Control: private`, `no-cache` ou `no-store`, a conversão não é salva. Isso é comum durante o desenvolvimento.

## E se o conteúdo só aparecer depois que o JavaScript rodar?

Para evitar que o agente receba apenas “Carregando…”, inclua a página em `routes` e `clientRoutes` e chame [`signalMarkdownReady()`](examples/next/app/docs/client/page.tsx) quando os dados estiverem visíveis. Configure a [rota de captura](examples/next/app/geo-markdown-internal/capture/route.ts) e defina o mesmo `GEO_CAPTURE_SECRET` de pelo menos 32 bytes no servidor e no terminal de captura.

```sh
npm install -D playwright
npx playwright install chromium
npx geo-markdown capture https://exemplo.com/docs/client
```

Só o navegador autorizado pelo comando envia o HTML renderizado. A captura fica disponível por sete dias por padrão. Antes da primeira captura ou após a expiração, pedidos exclusivos de Markdown recebem `503`. [Guia de captura](https://marcioscf.github.io/open-geo/captura/)

## Guias e recursos

- **Edge** — Use Redis via HTTP para compartilhar o cache entre instâncias. Veja os guias para [Vercel](https://marcioscf.github.io/open-geo/vercel/) e [Cloudflare Workers](https://marcioscf.github.io/open-geo/cloudflare/).
- **Agent Skills** — Baixe as skills para [escrever HTML para GEO](https://marcioscf.github.io/open-geo/skills/html-para-geo/) e [auditar uma página](https://marcioscf.github.io/open-geo/skills/auditar-html-para-geo/).
- **Desenvolvimento** — Na raiz do repositório, rode `npm test` para os testes unitários e `npm run docs:build` para gerar a documentação. Para `npm run test:platforms`, instale o Chromium via Playwright ou defina `GEO_CHROMIUM_PATH`.

[Licença MIT](LICENSE)
