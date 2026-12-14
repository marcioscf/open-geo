---
name: auditar-html-para-geo
description: Audita URLs públicas comparando HTML inicial, DOM renderizado e Markdown negociado. Use para verificar status, conteúdo, links e headers.
license: MIT
---

# Auditar HTML para GEO

## Colete evidências

Escolha uma URL canônica pública e uma rota client-side representativa, quando disponível. Use uma sessão anônima para evitar caminhos privados ou personalizados.

```sh
curl -sS -D html.headers -o page.html -H 'Accept: text/html' https://site.example/docs/install
curl -sS -D markdown.headers -o page.md -H 'Accept: text/markdown' https://site.example/docs/install
curl -sSI -H 'Accept: text/markdown, text/html, */*' https://site.example/docs/install
curl -sSI -H 'Accept: application/json' https://site.example/docs/install
```

1. Registre URL, status, redirecionamentos, `Content-Type` e `Vary`. Varie a ordem dos pedidos HTML e Markdown para detectar mistura no cache.
2. Compare a região principal, títulos, fatos, links e referências no HTML inicial, no DOM após os dados assíncronos e no Markdown.
3. Confirme que listas, tabelas e blocos de código continuam legíveis. Verifique links essenciais. Em negociação estrita, confirme `406` para formatos indisponíveis.
4. Valide que `HEAD` apresenta os cabeçalhos da representação sem corpo e que a variante client-side inclui os dados carregados depois de `DOMContentLoaded`.

## Registre os resultados

Para cada problema, indique a URL, a ação que o reproduz, o comportamento observado, o esperado e o impacto concreto. Priorize conteúdo ausente, referências quebradas e representações incorretas do cache. Repita a verificação após corrigir.

- [Testes de negociação Markdown](https://acceptmarkdown.com/)
- [Diretivas de cache HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control)
