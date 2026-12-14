import { mkdir, readFile, writeFile } from 'node:fs/promises';

const skills = {
  'html-para-geo': 'Escrever HTML para GEO',
  'auditar-html-para-geo': 'Auditar HTML para GEO',
};
const docs = new URL('../src/content/docs/skills/', import.meta.url);
await mkdir(docs, { recursive: true });

for (const [name, title] of Object.entries(skills)) {
  const original = await readFile(new URL('../../skills/' + name + '/SKILL.md', import.meta.url), 'utf8');
  const body = original.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').replace(/^\s*# [^\n]+\n+/, '').trim();
  const download = new URL('../public/downloads/skills/' + name + '/', import.meta.url);
  await mkdir(download, { recursive: true });
  await writeFile(new URL('SKILL.md', download), original);
  await writeFile(new URL(name + '.md', docs), '---\ntitle: ' + title + '\n---\n\n' +
    '[Baixar SKILL.md](../../downloads/skills/' + name + '/SKILL.md)\n\n' + body + '\n');
}
