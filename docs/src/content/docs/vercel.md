---
title: Vercel e Edge Runtime
---

Configure [o Proxy do Next.js](../instalacao/) com a origem canônica pública. No Route Handler de renderização, selecione o runtime Edge e use Redis por HTTP, como Upstash. Configure `GEO_ORIGIN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` e, opcionalmente, `GEO_CACHE_VERSION` no ambiente do projeto.

```ts
// app/geo-markdown-internal/render/route.ts
import { createNextMarkdownRoute } from 'geo-markdown/next';
import { createRedisStore } from 'geo-markdown/storage/redis';
import { options } from '../../../geo.config';

export const runtime = 'edge';

const handlers = createNextMarkdownRoute(options, {
  store: createRedisStore({
    url: process.env.UPSTASH_REDIS_REST_URL!,
    token: process.env.UPSTASH_REDIS_REST_TOKEN!,
  }),
});
export const GET = handlers.GET;
export const HEAD = handlers.HEAD;
```

Com Cache Components, use o Route Handler em Node.js e remova a declaração de `runtime`. Para [captura client-side](../captura/), use o mesmo store e a mesma versão nos dois handlers. A origem configurada precisa responder anonimamente para que o handler consiga buscar o HTML.

Após o deploy, peça HTML, Markdown e HTML novamente para a mesma URL. Confirme que o `Content-Type` acompanha o cabeçalho `Accept`.
