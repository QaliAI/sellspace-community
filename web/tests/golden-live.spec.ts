import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

// Golden operator workflow against a real backend: sign-up, workspace
// provisioning, lead, stage change, task, note, tour, then persistence after
// reload and after signing out and back in, tenant isolation, CSV and invitations.
//
// Needs the local stack and dev servers (see docs/INSTALL.md):
//   npm run local:supabase        # Docker: Postgres, GoTrue, PostgREST
//   npm run dev:api:local         # API handlers on :3001
//   npm run dev:local --prefix web   # frontend on :5174, proxies /api
//   LIVE_E2E_BASE_URL=http://127.0.0.1:5174 npx playwright test golden-live --prefix web
// Skipped when LIVE_E2E_BASE_URL is not set.

const base = process.env.LIVE_E2E_BASE_URL || ''
const mailpit = process.env.LIVE_E2E_MAILPIT_URL
if (mailpit) {
  const mailbox = new URL(mailpit)
  if (mailbox.protocol !== 'http:' || mailbox.hostname !== '127.0.0.1') {
    throw new Error('LIVE_E2E_MAILPIT_URL must point to a local test mailbox.')
  }
}
test.skip(!base, 'LIVE_E2E_BASE_URL is not set; this test needs the local Supabase stack.')
test.describe.configure({ mode: 'serial' })

const stamp = Date.now()
const owner = { email: `owner-${stamp}@example.test`, password: `local-${stamp}-pw`, workspace: `Golden Cowork ${stamp}` }
const rival = { email: `rival-${stamp}@example.test`, password: `local-${stamp}-pw2`, workspace: `Rival Cowork ${stamp}` }
const leadName = `Priya Natarajan ${stamp}`

async function confirmEmail(page: Page, account: typeof owner, mailbox: string) {
  await expect(page.getByText(/Open the confirmation email we sent/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Workspace Setup' })).toHaveCount(0)

  const search = new URL('/api/v1/search', mailbox)
  search.searchParams.set('query', `to:${account.email}`)
  let id: string | undefined
  await expect.poll(async () => {
    const response = await page.request.get(search.href)
    if (!response.ok()) return false
    const result = await response.json() as { messages: { ID: string }[] }
    id = result.messages?.[0]?.ID
    return Boolean(id)
  }, { message: 'GoTrue should deliver a confirmation to the local test inbox' }).toBe(true)
  const message = await page.request.get(new URL(`/api/v1/message/${id}`, mailbox).href)
  expect(message.ok()).toBeTruthy()
  const content = await message.json() as { HTML: string }
  const link = content.HTML.match(/href="([^"]+\/auth\/v1\/verify\?[^"]+)"/)?.[1]
  if (!link) throw new Error('The confirmation email did not contain a verification link.')
  const verification = new URL(link.replaceAll('&amp;', '&'))
  expect(verification.hostname).toBe('127.0.0.1')
  await page.goto(verification.href)
  expect(new URL(page.url()).pathname).toBe('/app')
  await page.getByLabel('Work email').fill(account.email)
  await page.getByLabel('Password').fill(account.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

async function signUp(page: Page, account: typeof owner) {
  await page.goto(`${base}/app`)
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByRole('button', { name: 'Create a workspace' }).click()
  await page.getByLabel('Workspace name').fill(account.workspace)
  await page.getByLabel('Work email').fill(account.email)
  await page.getByLabel('Password').fill(account.password)
  await page.getByRole('button', { name: 'Create workspace', exact: true }).click()
  if (mailpit) await confirmEmail(page, account, mailpit)
  await completeOnboarding(page, account)
}

// A new workspace opens the 3-step setup wizard.
async function completeOnboarding(page: Page, account: typeof owner) {
  await expect(page.getByRole('heading', { name: 'Workspace Setup' })).toBeVisible({ timeout: 20_000 })
  await page.getByLabel('Company / Brand Name').fill(account.workspace)
  await page.getByLabel('Primary Center Name').fill(`${account.workspace} Center`)
  await page.getByLabel('Physical Market / Region').fill('Minneapolis, MN')
  await page.getByLabel('Street Address').fill('1 Example Ave, Minneapolis, MN')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByText('Step 2 of 3')).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByText('Step 3 of 3')).toBeVisible()
  await page.getByRole('button', { name: 'Open Workspace' }).click({ timeout: 20_000 })
  await expect(page.getByRole('heading', { level: 1, name: `${account.workspace} Center`, exact: true })).toBeVisible({ timeout: 20_000 })
}

async function signIn(page: Page, account: typeof owner) {
  await page.goto(`${base}/app`)
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByLabel('Work email').fill(account.email)
  await page.getByLabel('Password').fill(account.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  // Provisioning creates "<name> Central"; the wizard adds "<name> Center". Either may be selected first.
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`^${account.workspace} Cent(ral|er)$`) })).toBeVisible({ timeout: 20_000 })
}

async function openLeads(page: Page) {
  await page.locator('button[aria-label="Leads"]').click()
  await expect(page.getByRole('heading', { name: 'All Leads' })).toBeVisible()
}

test('owner signs up, works a lead, and the work persists', async ({ page }) => {
  page.on('dialog', dialog => dialog.accept())
  const errors: string[] = []
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

  await signUp(page, owner)

  // Create a lead with qualification fields.
  await openLeads(page)
  await page.getByRole('button', { name: '+ Add Lead' }).click()
  const form = page.locator('form').filter({ hasText: 'Create New Lead' })
  await form.locator('input[name="name"]').fill(leadName)
  await form.locator('input[name="company"]').fill('Natarajan Legal')
  await form.locator('input[name="email"]').fill(`priya-${stamp}@example.test`)
  await form.locator('select[name="interest"]').selectOption('Private Office')
  await form.locator('input[name="teamSize"]').fill('5')
  await form.locator('input[name="budget"]').fill('4200')
  await form.locator('input[name="source"]').fill('Website')
  await form.getByRole('button', { name: 'Create Lead Record' }).click()
  await expect(page.getByRole('heading', { name: leadName })).toBeVisible()

  expect(await page.evaluate(() => [localStorage.getItem('sellspace_auth_session'), localStorage.getItem('crm_leads')])).toEqual([null, null])

  // Stage change, task, note.
  await page.getByLabel('Pipeline stage').selectOption('Qualified')
  await page.getByLabel('Task title').fill('Call about parking')
  await page.getByRole('button', { name: 'Add task' }).click()
  await page.getByLabel('New note').fill('Wants a window office.')
  await page.getByRole('button', { name: 'Save note' }).click()
  await expect(page.locator('.crm-timeline').getByText('Wants a window office.')).toBeVisible()

  // Tour.
  await page.locator('button[aria-label="Tours"]').click()
  await page.getByLabel('Select Lead').selectOption({ label: `${leadName} (Natarajan Legal) - Private Office` })
  await page.getByLabel('Tour Date').fill('2027-01-12')
  await page.getByLabel('Tour Time').fill('10:30')
  await page.getByRole('button', { name: 'Schedule Tour Appointment' }).click()
  await expect(page.locator('.crm-row').filter({ hasText: leadName }).first()).toBeVisible()

  // Wait for writes before checking the data from a fresh read.
  await page.waitForTimeout(2500)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.reload()
  await openLeads(page)
  await page.getByRole('row', { name: new RegExp(leadName) }).click()
  await expect(page.getByRole('heading', { name: leadName })).toBeVisible()
  await expect(page.locator('.crm-section .crm-row').filter({ hasText: 'Call about parking' })).toBeVisible()
  await expect(page.locator('.crm-timeline').getByText('Wants a window office.')).toBeVisible()
  await expect(page.getByText('$4,200').first()).toBeVisible()

  // Sign out (fresh browser state) and back in.
  await signIn(page, owner)
  await openLeads(page)
  await page.getByRole('row', { name: new RegExp(leadName) }).click()
  await expect(page.getByRole('heading', { name: leadName })).toBeVisible()
  await expect(page.getByLabel('Pipeline stage')).toHaveValue('Tour Scheduled')
  await expect(page.locator('.crm-section .crm-row').filter({ hasText: 'Call about parking' })).toBeVisible()
  await expect(page.locator('.crm-row').filter({ hasText: 'In-Person' }).first()).toBeVisible()

  await page.getByRole('button', { name: /Create Multi-Tier Quote/ }).click()
  await page.locator('#betterPriceInput').fill('1450')
  await page.route('**/rest/v1/rpc/save_workspace_changes*', route => route.abort(), { times: 1 })
  await page.getByRole('button', { name: 'Save and mark as sent' }).click()
  await expect(page.getByRole('alert')).toContainText('not saved')
  const [saveQuote] = await Promise.all([
    page.waitForResponse(response => response.request().method() === 'POST' && response.url().includes('/rest/v1/rpc/save_workspace_changes')),
    page.getByRole('button', { name: 'Retry save' }).click(),
  ])
  expect(saveQuote.ok()).toBeTruthy()
  expect(saveQuote.request().postDataJSON().p_changes).toMatchObject({ proposals: expect.any(Array), leads: expect.any(Array) })
  await page.reload()
  await openLeads(page)
  await page.getByRole('row', { name: new RegExp(leadName) }).click()
  await expect(page.getByText('MULTI-OPTION PROPOSAL', { exact: true })).toBeVisible()
  await expect(page.getByText('$1450/mo', { exact: true })).toBeVisible()

  expect(errors.filter(text => /not saved|Saving .* failed/i.test(text))).toEqual([])
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('a second workspace cannot see the first workspace\'s lead', async ({ page }) => {
  await signUp(page, rival)
  await openLeads(page)
  await expect(page.getByText(leadName)).toHaveCount(0)
  await page.getByLabel('Search leads').fill('Priya')
  await expect(page.getByText(leadName)).toHaveCount(0)
})

test('CSV import persists and the filtered export contains only the matching lead', async ({ page }) => {
  await signIn(page, owner)
  await openLeads(page)
  await page.getByRole('button', { name: 'Import CSV', exact: true }).click()
  const sample = fileURLToPath(new URL('../../docs/demo/community-sample-leads.csv', import.meta.url))
  await page.locator('input[type="file"]').setInputFiles(sample)
  await page.getByRole('button', { name: 'Preview import' }).click()
  await expect(page.getByRole('heading', { name: 'Staged Records Validation Preview' })).toBeVisible()
  await page.getByRole('button', { name: /Final CRM Import/ }).click()
  await expect(page.getByRole('heading', { name: 'Import Complete' })).toBeVisible()
  await expect(page.getByText('New Records', { exact: true }).locator('..').getByText('3', { exact: true })).toBeVisible()
  await page.reload()
  await openLeads(page)
  await expect(page.getByRole('row', { name: /Amina Diallo/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /Jonas Berg/ })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search leads' }).fill('Amina Diallo')
  const exportButton = page.getByRole('button', { name: 'Export CSV (1)', exact: true })
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  const csvPath = await download.path()
  expect(csvPath).not.toBeNull()
  const contents = await readFile(csvPath!, 'utf8')
  expect(contents).toContain('Amina Diallo')
  expect(contents.trim().split(/\r?\n/)).toHaveLength(2)
})

test('an invited operator can sign in and switch between their two workspaces', async ({ page, browser }) => {
  await signIn(page, owner)
  await page.getByRole('button', { name: 'Team', exact: true }).click()
  await page.getByLabel('Work email').fill(rival.email)
  await page.getByRole('button', { name: 'Create invitation link' }).click()
  const link = page.getByRole('textbox', { name: 'Invitation link' })
  await expect(link).toHaveValue(/#invite=/)

  const invitee = await browser.newPage()
  try {
    await invitee.goto(await link.inputValue())
    await expect(invitee.getByText(/You have a workspace invitation/)).toBeVisible()
    await invitee.getByLabel('Work email').fill(rival.email)
    await invitee.getByLabel('Password').fill(rival.password)
    await invitee.getByRole('button', { name: 'Sign in', exact: true }).click()
    const workspace = invitee.getByLabel('Workspace', { exact: true })
    await expect(workspace.locator('option:checked')).toHaveText(owner.workspace)
    await openLeads(invitee)
    await expect(invitee.getByRole('row', { name: new RegExp(leadName) })).toBeVisible()
    await workspace.selectOption({ label: rival.workspace })
    await expect(workspace.locator('option:checked')).toHaveText(rival.workspace)
    await openLeads(invitee)
    await expect(invitee.getByRole('row', { name: new RegExp(leadName) })).toHaveCount(0)
    await page.reload()
    await page.getByRole('button', { name: 'Team', exact: true }).click()
    await expect(page.getByText(rival.email, { exact: true })).toBeVisible()
    const role = page.getByLabel('Role for ' + rival.email)
    await role.selectOption('viewer')
    await expect(role).toHaveValue('viewer')
    await workspace.selectOption({ label: owner.workspace })
    await expect(invitee.getByRole('heading', {name:'Read-only workspace'})).toBeVisible()
    await expect(invitee.getByText(new RegExp(leadName)).first()).toBeVisible()
    await expect(invitee.getByRole('button', {name:'Add lead'})).toHaveCount(0)
    await role.selectOption('operator')
    await expect(role).toHaveValue('operator')
  } finally {
    await invitee.close()
  }
})

test('a stale editor cannot overwrite another operator and a failed write can be retried', async ({ page, browser }) => {
  await signIn(page, owner)
  const second = await browser.newPage()
  try {
    await signIn(second, owner)
    for (const tab of [page, second]) {
      await openLeads(tab)
      await tab.getByRole('row', { name: new RegExp(leadName) }).click()
    }
    const addNote = async (tab: Page, note: string) => {
      await tab.getByLabel('New note').fill(note)
      await tab.getByRole('button', { name: 'Save note' }).click()
    }
    await page.route('**/rest/v1/rpc/save_workspace_changes*', route => route.abort(), { times: 1 })
    await addNote(page, 'Confirmed by first editor')
    await expect(page.getByRole('alert')).toContainText('not saved')
    const saved = page.waitForResponse(r => r.request().method() === 'POST' && r.url().includes('/rest/v1/rpc/save_workspace_changes'))
    await page.getByRole('button', { name: 'Retry save' }).click()
    expect((await saved).ok()).toBeTruthy()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await addNote(second, 'Conflicting note')
    await expect(second.getByRole('alert')).toContainText('Another operator')
    await page.reload()
    await openLeads(page)
    await page.getByRole('row', { name: new RegExp(leadName) }).click()
    await expect(page.locator('.crm-timeline')).toContainText('Confirmed by first editor')
    await expect(page.locator('.crm-timeline')).not.toContainText('Conflicting note')
  } finally {
    await second.close()
  }
})

test('a personal schedule can be subscribed and revoked without sharing contact data', async ({ page }) => {
  await signIn(page,owner)
  await page.getByRole('button',{name:'Tours',exact:true}).click()
  await page.getByText('Subscribe to tour calendar').click()
  await page.getByRole('button',{name:'Create or replace my link'}).click()
  const input = page.getByLabel('Calendar subscription URL')
  await expect(input).toBeVisible()
  const url = await input.inputValue()
  const feed = await page.request.get(url)
  expect(feed.status()).toBe(200)
  const body = await feed.text()
  expect(body).toContain('BEGIN:VCALENDAR')
  expect(body).not.toContain(leadName)
  await page.getByRole('button',{name:'Revoke my link'}).click()
  await expect(page.getByText('Calendar link revoked.')).toBeVisible()
  expect((await page.request.get(url)).status()).toBe(404)
})

test('password recovery returns to sign-in with the new password', async ({ page }) => {
  test.skip(!mailpit, 'Requires the disposable local inbox')
  await page.goto(base + '/app')
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await page.getByLabel('Work email').fill(owner.email)
  await page.getByRole('button', { name: 'Email reset link' }).click()
  await expect(page.getByRole('status')).toContainText('check your inbox')
  let recovery = ''
  await expect.poll(async () => {
    const search = new URL('/api/v1/search', mailpit!)
    search.searchParams.set('query', 'to:' + owner.email)
    const result = await (await page.request.get(search.href)).json()
    for (const entry of result.messages ?? []) {
      const msg = await (await page.request.get(new URL('/api/v1/message/' + entry.ID, mailpit!).href)).json()
      const link = msg.HTML.match(/href="([^"]+\/auth\/v1\/verify\?[^"]+)"/)?.[1]?.replaceAll('&amp;', '&')
      if (link && new URL(link).searchParams.get('type') === 'recovery') recovery = link
    }
    return Boolean(recovery)
  }).toBe(true)
  expect(new URL(recovery).hostname).toBe('127.0.0.1')
  await page.goto(recovery)
  const changed = { ...owner, password: owner.password + '-updated' }
  await page.getByLabel('New password').fill(changed.password)
  await page.getByRole('button', { name: 'Update password' }).click()
  await expect(page.getByLabel('Work email')).toBeVisible()
  await signIn(page, changed)
})
