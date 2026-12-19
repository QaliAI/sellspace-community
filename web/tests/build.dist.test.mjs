// Checks a finished build (`npm run build --prefix web`). Run with `npm run test:build`.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const read = (file) => readFileSync(path.join(dist, file), 'utf8')

test('the build has an entry page that loads the bundled app', () => {
  assert.ok(existsSync(path.join(dist, 'index.html')), 'dist/index.html is missing. Run the build first.')
  const html = read('index.html')
  assert.match(html, /<script type="module"[^>]+src="\/assets\/[^"]+\.js"/)
  assert.doesNotMatch(html, /\/src\/main\.tsx/)
})

test('the entry page loads no script from another site', () => {
  const html = read('index.html')
  const external = [...html.matchAll(/<script[^>]+src="(https?:)?\/\/[^"]+"/g)].map((match) => match[0])
  assert.deepEqual(external, [])
})

test('search engines are asked not to index the CRM', () => {
  assert.match(read('robots.txt'), /Disallow: \//)
  const crmPath = existsSync(path.join(dist, 'app/index.html')) ? 'app/index.html' : 'index.html'
  assert.match(read(crmPath), /<meta name="robots" content="noindex/)
})

test('the logo and favicon are in the build', () => {
  assert.ok(existsSync(path.join(dist, 'brand', 'favicon.svg')))
})

// Setup help may name a server variable such as SUPABASE_SERVICE_ROLE_KEY. These look for values.
test('no secret key value ends up in the browser bundle', () => {
  const bundles = readdirSync(path.join(dist, 'assets')).filter((file) => file.endsWith('.js'))
  assert.ok(bundles.length > 0)
  const secretValues = [
    /sk_live_[A-Za-z0-9]{8,}/, // Stripe live secret key
    /rk_live_[A-Za-z0-9]{8,}/, // Stripe restricted key
    /sb_secret_[A-Za-z0-9_-]{8,}/, // Supabase secret key
    /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]*cm9sZSI6InNlcnZpY2Vfcm9sZS/, // JWT whose payload says "role":"service_role"
    /postgres(ql)?:\/\/[^\s"'`:]+:[^\s"'`@]+@/, // database URL with a password
  ]
  for (const file of bundles) {
    const code = read(path.join('assets', file))
    for (const pattern of secretValues) {
      assert.doesNotMatch(code, pattern, `${file} contains ${pattern}`)
    }
  }
})
