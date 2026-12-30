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

it('gives phones PNG icons of the declared size for the home screen', () => {
  const html = readFileSync('index.html', 'utf8');
  const { icons } = JSON.parse(readFileSync(`public${html.match(/rel="manifest" href="([^"]+)"/)![1]}`, 'utf8'));
  const files = icons.map((icon: { src: string; sizes: string }) => [icon.src, icon.sizes]);
  files.push([html.match(/rel="apple-touch-icon" href="([^"]+)"/)![1], '180x180']);
  expect(files.map(([, size]: string[]) => size)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  for (const [path, size] of files) {
    const png = readFileSync(`public${path}`);
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, path).toBe(size);
  }
});
