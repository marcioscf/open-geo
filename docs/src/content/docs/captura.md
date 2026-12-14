---
title: Captura client-side
---

Inclua o caminho público em `routes` e `clientRoutes`. Depois que os dados estiverem visíveis, chame `signalMarkdownReady()`. O helper também espera pelo documento e envia o DOM só na sessão autorizada.

```tsx
import { useEffect } from 'react';
import { signalMarkdownReady } from 'geo-markdown/client';

useEffect(() => {
  if (conteudoPublicoPronto) void signalMarkdownReady().catch(console.error);
}, [conteudoPublicoPronto]);
```

No Next.js, crie `app/geo-markdown-internal/capture/route.ts` e exporte o handler `POST`. Use a mesma origem, store e versão da rota de leitura. Em Edge, use Redis via HTTP e declare `runtime = 'edge'`. O Worker Cloudflare já inclui o endpoint de captura.

```ts
import { createNextMarkdownRoute } from 'geo-markdown/next';
import { createFileStore } from 'geo-markdown/storage/fs';
import { options } from '../../../geo.config';

const handlers = createNextMarkdownRoute(options, {
  store: createFileStore(process.env.GEO_CACHE_DIR),
  captureSecret: process.env.GEO_CAPTURE_SECRET,
});
export const POST = handlers.POST;
```

Defina `GEO_CAPTURE_SECRET` com o mesmo valor de pelo menos 32 bytes no servidor e no ambiente que executa a captura.

```sh
npm install -D playwright
npx playwright install chromium
npx geo-markdown capture https://site.example/docs/client
curl -i -H 'Accept: text/markdown' https://site.example/docs/client
```

O comando abre a página sem sessão de usuário e envia a captura depois que o app sinaliza conteúdo pronto. Antes da primeira captura, a versão HTML segue disponível. Pedidos exclusivos de Markdown recebem `503`. O snapshot expira após sete dias por padrão. Ajuste `snapshotTtlSeconds` conforme a frequência das atualizações.
