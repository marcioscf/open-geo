---
title: Markdown na URL que o seu site já usa
description: Negocie HTML e Markdown no Next.js e prepare conteúdo público para leitura por agentes.
template: splash
hero:
  title: Markdown na URL que o seu site já usa
  tagline: Negocie HTML ou Markdown pelo cabeçalho Accept e disponibilize o conteúdo principal das suas páginas para agentes.
  actions:
    - text: Instalar no Next.js
      link: ./instalacao/
      icon: right-arrow
    - text: Ver as skills
      link: ./skills/html-para-geo/
      variant: secondary
---

## Como funciona

1. A rota pública negocia HTML ou Markdown pelo cabeçalho `Accept`.
2. O pacote procura um arquivo editado à mão e depois consulta o Markdown gerado.
3. Quando precisa gerar, converte o HTML vindo do servidor. Rotas client-side usam a captura do navegador autorizado.

```sh
curl -i -H 'Accept: text/markdown' https://site.example/docs/install
```

Use as skills para [escrever HTML](./skills/html-para-geo/) e [auditar o conteúdo publicado](./skills/auditar-html-para-geo/).
