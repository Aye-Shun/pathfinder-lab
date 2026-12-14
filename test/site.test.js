// Checks for the static site itself. There is no build step, so these catch a
// broken import or a missing file before GitHub Pages serves it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sources = readdirSync(join(root, 'src')).filter(name => name.endsWith('.js'));

test('every module parses', () => {
  for (const name of sources) execFileSync(process.execPath, ['--check', join(root, 'src', name)]);
});

test('index.html only references files that exist', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m => m[1]);
  assert.ok(refs.includes('src/app.js') && refs.includes('src/style.css'));
  for (const ref of refs) assert.ok(existsSync(join(root, ref)), `missing ${ref}`);
});

test('every import in the page code names a real export', async () => {
  for (const name of sources) {
    const code = readFileSync(join(root, 'src', name), 'utf8');
    for (const [, names, from] of code.matchAll(/import\s*\{([^}]+)\}\s*from\s*'(\.[^']+)'/g)) {
      const path = join(root, 'src', from);
      assert.ok(existsSync(path), `${name} imports missing ${from}`);
      const mod = await import(path);
      for (const id of names.split(',').map(s => s.trim()).filter(Boolean)) {
        assert.ok(id in mod, `${name} imports ${id}, which ${from} does not export`);
      }
    }
  }
});

test('element ids used by app.js exist in index.html', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const app = readFileSync(join(root, 'src', 'app.js'), 'utf8');
  const ids = [...app.matchAll(/\$\('#([\w-]+)/g)].map(m => m[1]);
  assert.ok(ids.length > 10);
  for (const id of ids) assert.match(html, new RegExp(`id="${id}"`), `index.html has no #${id}`);
});
