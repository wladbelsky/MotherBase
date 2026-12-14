// Repository consistency: the cache-buster, the script order documented in CLAUDE.md, the vendored three.js
const fs = require('fs'),
  path = require('path');
const { test, expect } = require('@playwright/test');
const root = path.resolve(__dirname, '..'),
  read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('every script and stylesheet carries the same cache-buster, the one CLAUDE.md names', () => {
  const vs = [...read('index.html').matchAll(/(?:src|href)="[^"]+\?v=(\d+)"/g)].map(m => m[1]);
  expect(vs.length).toBeGreaterThan(5);
  expect(new Set(vs).size, 'one version on all tags').toBe(1);
  expect(read('CLAUDE.md')).toContain('Current: `v=' + vs[0] + '`');
});

test('CLAUDE.md lists the scripts in the order index.html loads them', () => {
  const order = [...read('index.html').matchAll(/src="js\/([\w-]+)\.js/g)]
    .map(m => m[1])
    .filter(n => n !== 'three.min' && n !== 'qrcode'); // the vendored libraries;
  expect(read('CLAUDE.md')).toContain('`' + order.join(' → ') + '`');
});

test('the vendored three.js is the version in package.json', () => {
  const v = JSON.parse(read('package.json')).devDependencies.three;
  expect(read('js/three.min.js').slice(0, 200)).toContain('(' + v + ')');
});

test('every dropdown option of a property fits Wallpaper Engine list: 18 characters at most', () => {
  const P = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'project.json'), 'utf8'))
      .general.properties,
    long = [];
  for (const k in P) for (const o of P[k].options || []) if (o.label.length > 18) long.push(k + ': ' + o.label);
  expect(long).toEqual([]);
});
