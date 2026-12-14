import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

export default defineConfig({
  site: process.env.PAGES_ORIGIN ?? 'http://localhost:4321',
  base: process.env.PAGES_BASE || '/',
  integrations: [starlight({
    title: 'geo-markdown',
    description: 'Markdown sob demanda e práticas de HTML para GEO.',
    defaultLocale: 'root',
    locales: { root: { label: 'Português', lang: 'pt-BR' } },
    customCss: ['./src/styles/theme.css'],
    sidebar: [
      { label: 'Comece aqui', link: '/' },
      { label: 'Integração', items: [
        { label: 'Instalação', slug: 'instalacao' },
        { label: 'Vercel', slug: 'vercel' },
        { label: 'Cloudflare', slug: 'cloudflare' },
        { label: 'Captura client-side', slug: 'captura' },
      ] },
      { label: 'Agent Skills', items: [
        { label: 'Escrever HTML', slug: 'skills/html-para-geo' },
        { label: 'Auditar HTML', slug: 'skills/auditar-html-para-geo' },
      ] },
    ],
  })],
});
