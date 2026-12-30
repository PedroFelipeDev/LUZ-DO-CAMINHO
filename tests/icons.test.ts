// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('downloads every icon the screens use, and no other (LDC-037)', () => {
  const listed = readFileSync('index.html', 'utf8').match(/icon_names=([a-z_,]+)/)![1].split(',');
  const used = new Set<string>();
  for (const file of readdirSync('components')) {
    const code = readFileSync(`components/${file}`, 'utf8');
    for (const [, body] of code.matchAll(/material-symbols-outlined[^>]*>([^<]*)</g)) {
      const names = body.includes('{') ? [...body.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]) : [body.trim()];
      names.filter(Boolean).forEach((name) => used.add(name));
    }
    for (const [, name] of code.matchAll(/\bicon: '([a-z_]+)'/g)) used.add(name);
  }
  expect([...used].sort()).toEqual(listed);
});
