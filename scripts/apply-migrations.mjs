#!/usr/bin/env node
// Applies migrations in filename order, non-interactively, stopping on the first failure.
// shortcut: 0006 alters a table and is not rerunnable against an already-migrated DB, so target a fresh DB.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const remote = process.argv.includes('--remote');
const wrangler = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));
const files = readdirSync(join(root, 'migrations'))
  .filter((name) => name.endsWith('.sql'))
  .sort();

if (files.length === 0) {
  console.error('No .sql migrations found in migrations/');
  process.exit(1);
}

for (const name of files) {
  const args = [
    wrangler,
    'd1',
    'execute',
    'coffe-operations-v1',
    '--yes',
    remote ? '--remote' : '--local',
    '--file',
    `migrations/${name}`,
  ];
  console.log(`Applying migrations/${name} (${remote ? 'remote' : 'local'})`);
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`Migration ${name} failed`);
    process.exit(result.status ?? 1);
  }
}
