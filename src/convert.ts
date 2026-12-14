import type { Element, Root, RootContent } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { toMdast } from 'hast-util-to-mdast';
import { gfmToMarkdown } from 'mdast-util-gfm';
import { toMarkdown } from 'mdast-util-to-markdown';

const omitted = new Set(['script', 'style', 'template', 'noscript', 'nav', 'footer', 'form', 'iframe', 'svg', 'dialog']);
const omittedRoles = new Set(['navigation', 'contentinfo', 'banner', 'dialog']);

function clean(children: RootContent[], pageUrl: string): RootContent[] {
  return children.filter((node) => {
    if (node.type !== 'element') return node.type === 'text';
    const { properties } = node;
    if (omitted.has(node.tagName) || properties.hidden === true || properties.ariaHidden === 'true' ||
      omittedRoles.has(String(properties.role))) return false;
    for (const property of ['href', 'src'] as const) {
      const value = properties[property];
      if (typeof value !== 'string' || value.trim() === '') continue;
      try {
        const url = new URL(value, pageUrl);
        const protocols = property === 'href' ? ['http:', 'https:', 'mailto:', 'tel:'] : ['http:', 'https:'];
        if (protocols.includes(url.protocol) && !url.username && !url.password) properties[property] = url.href;
        else delete properties[property];
      } catch {
        delete properties[property];
      }
    }
    node.children = clean(node.children, pageUrl) as Element['children'];
    return true;
  });
}

function find(node: Root | Element, tag: string): Element | undefined {
  for (const child of node.children) {
    if (child.type !== 'element') continue;
    if (child.tagName === tag || (tag === 'main' && child.properties.role === 'main')) return child;
    const nested = find(child, tag);
    if (nested) return nested;
  }
}

export function htmlToMarkdown(html: string, pageUrl: string): string {
  const parsed = fromHtml(html);
  const body = find(parsed, 'body') ?? parsed;
  body.children = clean(body.children, pageUrl) as Element['children'];
  const principal = find(body, 'main') ?? find(body, 'article') ?? body;
  const document = toMdast({ type: 'root', children: principal.children });
  const markdown = toMarkdown(document, { extensions: [gfmToMarkdown()], fences: true }).trim();
  return markdown ? markdown + '\n' : '';
}
