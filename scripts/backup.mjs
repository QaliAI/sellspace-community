// Use the standard PG* environment or a local Supabase Postgres container.
// Never pass database passwords as process arguments. Restore always creates a new DB.
import { closeSync, mkdirSync, openSync, renameSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const [mode, argument] = process.argv.slice(2)
const container = process.env.SELLSPACE_PG_CONTAINER
if (container && !/^[a-zA-Z0-9][a-zA-Z0-9_.-]+$/.test(container)) throw new Error('Invalid container name')
const db = process.env.PGDATABASE || (container ? 'postgres' : '')
if (!db || !/^[a-zA-Z0-9_-]+$/.test(db)) throw new Error('Set PGDATABASE to a database name.')
function run(tool, args, input='ignore', output='inherit') {
  const cmd = container ? ['docker','exec','-i',container,tool,'-U',mode === 'restore' ? 'supabase_admin' : 'postgres'] : [tool]
  const result = spawnSync(cmd[0], [...cmd.slice(1), ...args], {stdio:[input,output,'inherit']})
  if (result.error || result.status !== 0) throw new Error(tool + ' failed. Check the server logs.')
}
function backup() {
  if (!process.env.SELLSPACE_BACKUP_DIR) throw new Error('Choose an encrypted backup volume with SELLSPACE_BACKUP_DIR.')
  const directory = resolve(process.env.SELLSPACE_BACKUP_DIR)
  mkdirSync(directory, {recursive:true,mode:0o700})
  const file = join(directory, 'sellspace-' + new Date().toISOString().replace(/[:.]/g,'-') + '.dump')
  const fd = openSync(file+'.partial','wx',0o600)
  try {
    run('pg_dump',['-Fc','--no-password','-n','public','-n','auth','-d',db],'ignore',fd)
  } finally { closeSync(fd) }
  const check = openSync(file+'.partial','r')
  try { run('pg_restore',['--list'],check,'ignore') } finally { closeSync(check) }
  renameSync(file+'.partial',file)
  console.log(file)
}

if (mode === 'restore') {
  const target = process.env.SELLSPACE_RESTORE_DB
  if (!/^sellspace_restore_[a-z0-9_]{1,32}$/.test(target || '') || target === db) {
    throw new Error('Choose a new database named sellspace_restore_<suffix>.')
  }
  const archive = openSync(argument,'r')
  try {
    run('createdb',['--no-password','--maintenance-db='+db,'--template=template0',target])
    // template0 already contains an empty public schema. Remove only that
    // empty schema on this newly created database, without CASCADE.
    run('psql',['-X','-v','ON_ERROR_STOP=1','-d',target,'-c','DROP SCHEMA IF EXISTS public RESTRICT'])
    run('pg_restore',['--no-password','--single-transaction','--exit-on-error','-d',target],archive)
    run('psql',['-X','-v','ON_ERROR_STOP=1','-d',target,'-c',
      'SELECT (SELECT count(*) FROM auth.users) AS accounts, (SELECT count(*) FROM public.workspaces) AS workspaces, (SELECT count(*) FROM public.leads) AS leads'])
  } finally { closeSync(archive) }
} else if (mode === 'watch') {
  const hours = Number(process.env.SELLSPACE_BACKUP_HOURS || 24)
  if (!Number.isInteger(hours) || hours < 1 || hours > 168) throw new Error('Use 1 to 168 hours.')
  for (;;) {
    backup()
    await delay(hours * 3600000)
  }
} else if (!mode) backup()
else throw new Error('Choose watch, restore, or omit the argument for a single backup.')
