import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function listJs(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listJs(full);
    return entry.name.endsWith('.js') ? [full] : [];
  });
}

function schemaTables(sql) {
  return new Set(
    [...sql.matchAll(/CREATE TABLE IF NOT EXISTS\s+(?:public\.)?([a-z_]+)/gi)].map((match) => match[1].toLowerCase()),
  );
}

test('every table the API reads or writes is created by web/supabase_schema.sql', () => {
  const schema = schemaTables(fs.readFileSync(path.join(root, 'web/supabase_schema.sql'), 'utf8'));
  const used = new Set();
  for (const file of [...listJs(path.join(root, 'api')), ...listJs(path.join(root, 'server'))]) {
    for (const match of fs.readFileSync(file, 'utf8').matchAll(/\.from\('([a-z_]+)'\)/g)) {
      used.add(match[1]);
    }
  }
  const missing = [...used].filter((table) => !schema.has(table)).sort();
  assert.deepEqual(missing, [], `Tables used by api/ or server/ but missing from supabase_schema.sql: ${missing.join(', ')}`);
});

test('each migration table is also in the baseline schema, so a fresh install gets it', () => {
  const schema = schemaTables(fs.readFileSync(path.join(root, 'web/supabase_schema.sql'), 'utf8'));
  const migrationDir = path.join(root, 'web/supabase/migrations');
  for (const name of fs.readdirSync(migrationDir).filter((file) => file.endsWith('.sql'))) {
    const tables = schemaTables(fs.readFileSync(path.join(migrationDir, name), 'utf8'));
    for (const table of tables) {
      assert.ok(schema.has(table), `${name} creates ${table}, which is missing from supabase_schema.sql`);
    }
  }
});
