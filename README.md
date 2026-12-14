# geo-markdown

Sirva Markdown e HTML na mesma URL em projetos Next.js. Com `Accept: text/markdown`, o pacote entrega o arquivo `.md` da rota, reutiliza uma versão gerada ou converte o HTML público. A captura opcional cobre conteúdo que aparece depois da renderização no navegador.

## Instalação

```sh
npm install geo-markdown
```

Para testar o pacote localmente antes da publicação no npm, rode `npm ci` e `npm pack` e instale o tarball gerado no app.

No Next.js 16 App Router, configure [o Proxy](examples/next/proxy.ts), [as rotas públicas](examples/next/geo.config.ts) e [o Route Handler](examples/next/app/geo-markdown-internal/render/route.ts). Use `skipProxyUrlNormalize: true` no `next.config` e defina `GEO_ORIGIN` como a origem pública do app. [Guia de instalação](docs/src/content/docs/instalacao.md)

```sh
curl -i -H 'Accept: text/markdown' https://site.example/docs/install
curl -I -H 'Accept: text/markdown' https://site.example/docs/install
```

`/docs/install` pode ter Markdown escrito à mão em `public/geo-markdown/docs/install/index.md`. A rota `/` usa `public/geo-markdown/index.md`. Uma regra como `/docs/**` inclui `/docs` e suas subrotas. Escolha rotas anônimas com conteúdo público estável. Requisições com cookies, autorização ou query seguem o fluxo normal do app.

| Ambiente | Integração | Armazenamento |
| --- | --- | --- |
| Node com disco gravável | Route Handler do Next.js | Arquivos `.md` |
| Vercel | Proxy em Node.js e Route Handler Edge | [Redis via HTTP](docs/src/content/docs/vercel.md) |
| Cloudflare | Worker com Service Binding para o Next.js | [Redis via HTTP](docs/src/content/docs/cloudflare.md) |

## Captura client-side

Declare as rotas em `clientRoutes`, adicione o handler de captura e chame `signalMarkdownReady()` depois que o conteúdo público estiver no DOM. Configure `GEO_CAPTURE_SECRET` com o mesmo valor de pelo menos 32 bytes no app e no ambiente em que roda o comando. [Exemplo React](examples/next/app/docs/client/page.tsx) · [Guia de captura](docs/src/content/docs/captura.md)

```sh
npm install -D playwright
npx playwright install chromium
npx geo-markdown capture https://site.example/docs/client
```

O navegador de captura usa uma sessão limpa e envia uma autorização temporária apenas ao endpoint de captura. O app guarda o Markdown por sete dias por padrão.

## Desenvolvimento

```sh
npm ci
npm test
npm run build
npm run dev --workspace examples/next
```

`npm run test:platforms` verifica a instalação a partir do tarball, os handlers do Next.js e os Workers. Instale o Chromium via Playwright ou aponte `GEO_CHROMIUM_PATH` para um Chromium disponível. `npm run docs:build` gera o site estático em `docs/dist`.

As [Agent Skills](skills) estão versionadas no repositório. O site é gerado a partir dos mesmos arquivos `SKILL.md`. Em **Settings → Pages**, escolha **GitHub Actions** como origem da publicação.
