---
name: html-para-geo
description: Melhora o HTML público para que pessoas e agentes encontrem, leiam e citem o conteúdo. Use ao criar ou revisar páginas, docs e artigos.
license: MIT
---

# Escrever HTML para GEO

## Identifique o conteúdo público

1. Abra a URL canônica em uma sessão anônima e identifique o conteúdo principal.
2. Inclua título, resumo, fatos e links essenciais no HTML inicial quando possível. Use componentes de servidor ou páginas estáticas quando os dados públicos já estiverem disponíveis.
3. Para conteúdo que depende do navegador, escolha um sinal explícito de que os dados importantes estão visíveis. Documente quando uma captura pode começar.

## Organize o HTML

- Defina `lang` no elemento `html`, um `title` descritivo e uma URL canônica para representações duplicadas.
- Use `main` para o conteúdo principal, `article` para conteúdo independente, `nav` para navegação e títulos que reflitam a hierarquia do texto.
- Publique links com `a href` e rótulos descritivos. Inclua referências perto dos fatos que elas sustentam.
- Use listas para etapas, `pre` com `code` para exemplos e `th` para cabeçalhos de tabelas. Dê texto alternativo às imagens informativas e use `alt=""` nas decorativas.
- Mantenha valores, unidades, datas e definições em texto legível. Alinhe dados estruturados com o conteúdo visível.

```html
<main>
  <article>
    <h1>Instalar o conector</h1>
    <p>O conector requer Node.js 22.12 ou superior.</p>
    <h2>Instalação com npm</h2>
    <pre><code>npm install meu-conector</code></pre>
    <p>Confira a <a href="/docs/compatibilidade">matriz de compatibilidade</a>.</p>
  </article>
</main>
```

## Verifique a mudança

Compare o HTML inicial, o DOM renderizado e o Markdown negociado. Confirme se título, fatos, referências e destinos dos links aparecem nas representações relevantes.

- [Semântica em HTML](https://developer.mozilla.org/en-US/docs/Glossary/Semantics)
- [Práticas de SEO para JavaScript](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)
