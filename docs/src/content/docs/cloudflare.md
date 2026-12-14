---
title: Cloudflare Workers
---

O Worker frontal negocia a representação e acessa o app Next.js pelo Service Binding `NEXT_APP`. O app de origem roda em um segundo Worker via OpenNext.

```jsonc
{
  "name": "geo-markdown-front",
  "main": "src/worker.ts",
  "compatibility_date": "2026-11-01",
  "vars": { "GEO_ORIGIN": "https://site.example" },
  "services": [{ "binding": "NEXT_APP", "service": "geo-markdown-next-origin" }]
}
```

No handler `fetch`, use `createCloudflareMarkdownHandler` de `geo-markdown/cloudflare`. Configure `fetchOrigin: (request) => env.NEXT_APP.fetch(request)` e crie o store com `createRedisStore` de `geo-markdown/storage/redis`. O Worker de exemplo está em `examples/cloudflare/src/worker.ts`.

1. Rode `npm run build` e `npm run build:worker --workspace examples/cloudflare/origin` a partir da raiz. Implante a origem com `npm run deploy --workspace examples/cloudflare/origin`.
2. Defina `GEO_ORIGIN` com o domínio público do Worker frontal. Configure `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` com `wrangler secret put`. Para habilitar a captura, configure também `GEO_CAPTURE_SECRET`.
3. Implante o Worker frontal com `npm run deploy --workspace examples/cloudflare`. Associe seu domínio a esse Worker e teste a negociação com `curl`.

Para uma origem acessível só pelo Service Binding, mantenha `workers_dev` e `preview_urls` desabilitados no Worker de origem.

[Next.js no Cloudflare Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) · [HTTP Service Bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/)
