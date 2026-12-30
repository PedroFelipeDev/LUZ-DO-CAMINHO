import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const folder = 'supabase/templates';

it.each(readdirSync(folder))('%s carries the link and an image the site serves', (file) => {
  const html = readFileSync(`${folder}/${file}`, 'utf8');
  expect(html).toContain('<a href="{{ .ConfirmationURL }}"');
  const image = html.match(/<img src="https:\/\/luzdocaminho\.vercel\.app\/([^"]+)"/)?.[1];
  expect(existsSync(`public/${image}`)).toBe(true);
});
