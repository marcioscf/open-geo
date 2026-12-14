---
title: Instalação no Next.js
---

Use Next.js 16 com App Router e Node.js 22.12 ou superior. O pacote ainda não está publicado no registro do npm. Para instalá-lo, clone o repositório ao lado do seu app e substitua `meu-app` pelo nome da pasta do projeto.

```sh
git clone https://github.com/marcioscf/open-geo.git
cd open-geo
npm ci
npm pack --pack-destination ../meu-app
cd ../meu-app
npm install ./geo-markdown-0.1.0.tgz
```

Se o build rodar em outra máquina, inclua o arquivo `.tgz` junto com o `package.json` e o `package-lock.json` do app.

Adicione `geo.config.ts` ao lado de `app`. Use a origem pública do app e configure as rotas anônimas nas quais o conteúdo principal pode ser compartilhado.

```ts
import type { MarkdownOptions } from 'geo-markdown';

export const options = {
  origin: process.env.GEO_ORIGIN ?? 'http://localhost:3000',
  routes: ['/docs/**', '/sobre'],
  clientRoutes: [],
  version: process.env.GEO_CACHE_VERSION ?? '1',
} satisfies MarkdownOptions;
```

Defina `skipProxyUrlNormalize: true` no `next.config` para preservar os headers de navegação e prefetch do App Router.

```ts
// proxy.ts
import { createNextMarkdownProxy } from 'geo-markdown/next';
import { options } from './geo.config';

export const proxy = createNextMarkdownProxy(options);
export const config = { matcher: ['/((?!_next(?:/|$)|api(?:/|$)).*)'] };
```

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

O cache fica em `.geo-markdown/cache` por padrão. Use um volume gravável persistente e configure `GEO_CACHE_VERSION` para trocar a versão do cache. A resposta pode ser convertida sem gravação quando a origem usar `private`, `no-cache` ou `no-store`.

Para `/docs/install`, um arquivo `public/geo-markdown/docs/install/index.md` tem prioridade. Arquivos em `public` ficam acessíveis diretamente e devem conter apenas material público.

```sh
curl -I -H 'Accept: text/html' http://localhost:3000/docs/install
curl -i -H 'Accept: text/markdown' http://localhost:3000/docs/install
curl -I -H 'Accept: application/json' http://localhost:3000/docs/install
```

Verifique `Vary: Accept` e `Content-Type: text/markdown; charset=utf-8`. O último pedido retorna `406` em uma rota negociada. Para preservar `Vary` no Next.js, o Proxy consulta a origem também para HTML anônimo nas rotas negociadas. Apps com `basePath` exigem uma integração específica.
