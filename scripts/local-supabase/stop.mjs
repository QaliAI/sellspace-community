// Removes the containers and network created by start.mjs. Data is discarded.
import { execFileSync } from 'node:child_process'

for (const name of ['sellspace-local-rest', 'sellspace-local-auth', 'sellspace-local-db', 'sellspace-local-mailpit']) {
  try { execFileSync('docker', ['rm', '-f', name], { stdio: 'ignore' }) } catch { /* already gone */ }
}
try { execFileSync('docker', ['network', 'rm', 'sellspace-local'], { stdio: 'ignore' }) } catch { /* already gone */ }
console.log('Local Supabase stack removed.')
