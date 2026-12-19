// Starts a disposable, fully local Supabase-compatible backend in Docker for
// development and for the end-to-end persistence test. Nothing here touches a
// hosted Supabase project. Each new stack generates fresh local secrets.
//
//   node scripts/local-supabase/start.mjs     # start, apply schema, write env
//   node scripts/local-supabase/stop.mjs      # remove the containers
//
// Containers: Postgres (supabase/postgres), GoTrue (auth) and PostgREST (data),
// on a private Docker network, plus a small Node proxy started by this script
// that exposes them at http://127.0.0.1:54321/auth/v1 and /rest/v1 like the
// hosted Supabase API. Generated settings are written to
// scripts/local-supabase/.env.local (gitignored), which `npm run dev:api` and
// the Vite dev server read.
//
// An existing local stack is preserved unless the operator explicitly runs --reset.

import { execFileSync } from 'node:child_process'
import { createHmac, randomBytes } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..', '..')
const NETWORK = 'sellspace-local'
const DB = 'sellspace-local-db'
const AUTH = 'sellspace-local-auth'
const REST = 'sellspace-local-rest'
const MAIL = 'sellspace-local-mailpit'
const confirmEmail = process.argv.includes('--confirm-email')
const appUrl = process.env.LOCAL_SUPABASE_APP_URL || 'http://127.0.0.1:5174/app'
const DB_PORT = Number(process.env.LOCAL_DB_PORT || 54322)
const AUTH_PORT = 54329 + 1000
const REST_PORT = 54329 + 1001
const API_PORT = Number(process.env.LOCAL_SUPABASE_PORT || 54321)
const MAIL_PORT = Number(process.env.LOCAL_MAILPIT_PORT || 54324)
const IMAGES = {
  db: process.env.LOCAL_DB_IMAGE || 'public.ecr.aws/supabase/postgres:17.11.0.006',
  auth: process.env.LOCAL_AUTH_IMAGE || 'public.ecr.aws/supabase/gotrue:v2.197.0',
  rest: process.env.LOCAL_REST_IMAGE || 'public.ecr.aws/supabase/postgrest:v16.5',
  mail: process.env.LOCAL_MAIL_IMAGE || 'public.ecr.aws/supabase/mailpit:v1.31.3',
}

function runDocker(args, input) {
  try {
    return execFileSync('docker', args, { input, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] }).toString().trim()
  } catch (error) {
    // The underlying exception includes command arguments, such as database passwords.
    const detail = error.stderr?.toString().trim() || error.code || 'unknown error'
    throw new Error(`Docker ${args[0]} failed: ${detail}`)
  }
}

const docker = (...args) => runDocker(args)
const tryDocker = (...args) => { try { return docker(...args) } catch { return '' } }
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

function base64url(value) {
  return Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url')
}

function signJwt(payload, secret) {
  const header = base64url({ alg: 'HS256', typ: 'JWT' })
  const body = base64url(payload)
  const signature = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url')
  return `${header}.${body}.${signature}`
}

async function waitFor(check, label, attempts = 60) {
  for (let i = 0; i < attempts; i += 1) {
    if (await check()) return
    await sleep(1000)
  }
  throw new Error(`${label} did not become ready`)
}

function psql(sql, password) {
  return runDocker(['exec', '-i', '-e', `PGPASSWORD=${password}`, DB, 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-h', '127.0.0.1', '-d', 'postgres', '-q'], sql)
}

const password = randomBytes(18).toString('base64url')
const jwtSecret = randomBytes(32).toString('base64url')
const now = Math.floor(Date.now() / 1000)
const anonKey = signJwt({ role: 'anon', iss: 'supabase-local', iat: now, exp: now + 60 * 60 * 24 * 30 }, jwtSecret)
const serviceKey = signJwt({ role: 'service_role', iss: 'supabase-local', iat: now, exp: now + 60 * 60 * 24 * 30 }, jwtSecret)

const containerNames = docker('container', 'ls', '--all', '--format', '{{.Names}}').split(/\r?\n/)
const existing = [REST, AUTH, DB, MAIL].filter(name => containerNames.includes(name))
if (existing.length && !process.argv.includes('--reset')) {
  console.error('A local SellSpace stack already exists. Back up any data you need before running npm run local:supabase -- --reset.')
  process.exit(1)
}
for (const name of existing) docker('rm', '-f', name)
if (!tryDocker('network', 'inspect', NETWORK)) docker('network', 'create', NETWORK)

console.log('Starting Postgres...')
docker('run', '-d', '--name', DB, '--network', NETWORK, '-e', `POSTGRES_PASSWORD=${password}`,
  '-p', `127.0.0.1:${DB_PORT}:5432`, IMAGES.db)
// pg_isready answers during first-boot init. Wait for real queries, then give
// the service roles this run's password: connections from inside the container
// are trusted, so a local check would not prove the password works.
await waitFor(() => tryDocker('exec', DB, 'psql', '-U', 'postgres', '-h', '127.0.0.1', '-tAc', 'select 1') === '1', 'Postgres', 120)
await sleep(2000)
for (const role of ['supabase_auth_admin', 'authenticator']) {
  docker('exec', DB, 'psql', '-U', 'supabase_admin', '-h', '127.0.0.1', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', `ALTER ROLE ${role} WITH LOGIN PASSWORD '${password}'`)
}

const mailSettings = []
if (confirmEmail) {
  docker('run', '-d', '--name', MAIL, '--network', NETWORK, '-p', `127.0.0.1:${MAIL_PORT}:8025`, IMAGES.mail)
  mailSettings.push(
    '-e', `GOTRUE_SMTP_HOST=${MAIL}`, '-e', 'GOTRUE_SMTP_PORT=1025',
    '-e', 'GOTRUE_SMTP_ADMIN_EMAIL=sellspace@example.test',
    '-e', 'GOTRUE_MAILER_URLPATHS_CONFIRMATION=/auth/v1/verify',
    '-e', 'GOTRUE_MAILER_URLPATHS_RECOVERY=/auth/v1/verify',
  )
  await waitFor(async () => {
    try { return (await fetch(`http://127.0.0.1:${MAIL_PORT}/livez`)).ok } catch { return false }
  }, 'Mailpit')
}

console.log('Starting GoTrue (auth)...')
docker('run', '-d', '--name', AUTH, '--network', NETWORK, '-p', `127.0.0.1:${AUTH_PORT}:9999`,
  '-e', 'GOTRUE_API_HOST=0.0.0.0', '-e', 'PORT=9999',
  '-e', 'GOTRUE_DB_DRIVER=postgres',
  '-e', `GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:${password}@${DB}:5432/postgres`,
  '-e', `API_EXTERNAL_URL=http://127.0.0.1:${API_PORT}/auth/v1`,
  '-e', `GOTRUE_SITE_URL=${appUrl}`,
  '-e', `GOTRUE_URI_ALLOW_LIST=${appUrl}`,
  '-e', `GOTRUE_JWT_SECRET=${jwtSecret}`, '-e', 'GOTRUE_JWT_EXP=3600', '-e', 'GOTRUE_JWT_AUD=authenticated',
  '-e', 'GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated', '-e', 'GOTRUE_JWT_ADMIN_ROLES=service_role',
  '-e', 'GOTRUE_DISABLE_SIGNUP=false', '-e', 'GOTRUE_EXTERNAL_EMAIL_ENABLED=true',
  '-e', `GOTRUE_MAILER_AUTOCONFIRM=${!confirmEmail}`, '-e', 'GOTRUE_SMS_AUTOCONFIRM=true',
  ...mailSettings,
  IMAGES.auth)
await waitFor(async () => {
  try { return (await fetch(`http://127.0.0.1:${AUTH_PORT}/health`)).ok } catch { return false }
}, 'GoTrue')

console.log('Applying schema and migrations...')
psql(`DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;`, password)
psql(readFileSync(path.join(root, 'web', 'supabase_schema.sql'), 'utf8'), password)
const migrationsDir = path.join(root, 'web', 'supabase', 'migrations')
for (const file of readdirSync(migrationsDir).filter(name => name.endsWith('.sql')).sort()) {
  psql(readFileSync(path.join(migrationsDir, file), 'utf8'), password)
}

console.log('Starting PostgREST (data API)...')
docker('run', '-d', '--name', REST, '--network', NETWORK, '-p', `127.0.0.1:${REST_PORT}:3000`,
  '-e', `PGRST_DB_URI=postgres://authenticator:${password}@${DB}:5432/postgres`,
  '-e', 'PGRST_DB_SCHEMAS=public', '-e', 'PGRST_DB_ANON_ROLE=anon',
  '-e', `PGRST_JWT_SECRET=${jwtSecret}`, '-e', 'PGRST_DB_USE_LEGACY_GUCS=false',
  IMAGES.rest)
await waitFor(async () => {
  try { return (await fetch(`http://127.0.0.1:${REST_PORT}/`, { headers: { apikey: anonKey } })).status < 500 } catch { return false }
}, 'PostgREST')

const env = [
  '# Generated by scripts/local-supabase/start.mjs. Local and disposable. Do not commit.',
  `VITE_SUPABASE_URL=http://127.0.0.1:${API_PORT}`,
  `VITE_SUPABASE_ANON_KEY=${anonKey}`,
  `SUPABASE_URL=http://127.0.0.1:${API_PORT}`,
  `SUPABASE_SERVICE_ROLE_KEY=${serviceKey}`,
  `LOCAL_DB_URL=postgres://postgres:${password}@127.0.0.1:${DB_PORT}/postgres`,
  'SELLSPACE_API_PROXY=http://127.0.0.1:3001',
  '',
].join('\n')
writeFileSync(path.join(here, '.env.local'), env)

// Gateway: same paths as hosted Supabase. Runs until this process is stopped.
const routes = [
  { prefix: '/auth/v1', port: AUTH_PORT },
  { prefix: '/rest/v1', port: REST_PORT },
]
const gateway = http.createServer((request, response) => {
  const route = routes.find(item => request.url.startsWith(item.prefix))
  const origin = new URL(appUrl).origin
  if (request.headers.origin && request.headers.origin !== origin) {
    response.writeHead(403)
    response.end()
    return
  }
  const cors = {
    'Access-Control-Allow-Origin': origin,
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': request.headers['access-control-request-headers'] || '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    'Access-Control-Expose-Headers': 'Content-Range, X-Total-Count',
  }
  if (request.method === 'OPTIONS') {
    response.writeHead(204, cors)
    response.end()
    return
  }
  if (!route) {
    response.writeHead(404, cors)
    response.end()
    return
  }
  const upstream = http.request({
    host: '127.0.0.1',
    port: route.port,
    method: request.method,
    path: request.url.slice(route.prefix.length) || '/',
    headers: { ...request.headers, host: `127.0.0.1:${route.port}` },
  }, upstreamResponse => {
    const headers = { ...upstreamResponse.headers }
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase().startsWith('access-control-')) delete headers[key]
    }
    response.writeHead(upstreamResponse.statusCode || 502, { ...headers, ...cors })
    upstreamResponse.pipe(response)
  })
  upstream.on('error', () => {
    response.writeHead(502, cors)
    response.end()
  })
  request.pipe(upstream)
})
gateway.listen(API_PORT, '127.0.0.1', () => {
  console.log(`Local Supabase API on http://127.0.0.1:${API_PORT} (auth and rest)`)
  console.log(`Settings written to ${path.relative(root, path.join(here, '.env.local'))}`)
  console.log('Next: npm run dev:api:local, and npm run dev:local --prefix web. Ctrl+C stops the gateway; stop.mjs removes containers.')
})

if (process.argv.includes('--detach-check')) {
  // Used by tests: prove the stack answers, then exit.
  const response = await fetch(`http://127.0.0.1:${API_PORT}/auth/v1/health`)
  console.log(`auth health ${response.status}`)
  gateway.close()
}

