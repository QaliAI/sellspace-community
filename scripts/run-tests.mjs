// Runs the Node test files under web/tests, one file at a time.
//
//   node scripts/run-tests.mjs          every *.test.mjs except the two kinds below
//   node scripts/run-tests.mjs --dist   *.dist.test.mjs, which check a finished build
//
// *.db.test.mjs files need Postgres and run with `npm run test:rls`.
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const testsDir = path.join(root, 'web', 'tests')
const distOnly = process.argv.includes('--dist')

function testFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return testFiles(full)
    return entry.name.endsWith('.test.mjs') ? [full] : []
  })
}

const files = testFiles(testsDir)
  .filter((file) => !file.endsWith('.db.test.mjs'))
  .filter((file) => file.endsWith('.dist.test.mjs') === distOnly)
  .sort()

if (files.length === 0) {
  console.log('No test files to run.')
  process.exit(0)
}

const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...files], { stdio: 'inherit' })
process.exit(result.status ?? 1)
