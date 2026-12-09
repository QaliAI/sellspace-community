import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../api');
const VERCEL_HOBBY_FUNCTION_LIMIT = 12;

function countFunctions(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).reduce((total, entry) => {
    if (entry.isDirectory()) return total + countFunctions(path.join(dir, entry.name));
    return total + (entry.name.endsWith('.js') ? 1 : 0);
  }, 0);
}

test('api/ stays within the Vercel Hobby serverless function limit', () => {
  const count = countFunctions(apiDir);
  assert.ok(
    count <= VERCEL_HOBBY_FUNCTION_LIMIT,
    `api/ has ${count} function files; Vercel Hobby allows ${VERCEL_HOBBY_FUNCTION_LIMIT}. Fold new routes into an existing function behind a vercel.json rewrite.`,
  );
});

test('ingestion credentials are reachable through the vercel.json rewrite', () => {
  const config = JSON.parse(fs.readFileSync(path.resolve(apiDir, '../vercel.json'), 'utf8'));
  const rewrite = config.rewrites.find((item) => item.source === '/api/ingestion/credentials');
  assert.equal(rewrite?.destination, '/api/vault?action=ingestion-credentials');
  const generic = config.rewrites.findIndex((item) => item.source === '/api/(.*)');
  assert.ok(config.rewrites.indexOf(rewrite) < generic, 'rewrite must come before the catch-all');
});

function listFunctions(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listFunctions(full);
    return entry.name.endsWith('.js') ? [full] : [];
  });
}

test('every api function loads and exports a handler', () => {
  const require = createRequire(import.meta.url);
  for (const file of listFunctions(apiDir)) {
    const handler = require(file);
    assert.equal(typeof handler, 'function', `${path.relative(apiDir, file)} must export a function`);
  }
});
