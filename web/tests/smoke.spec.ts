import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

test('operator can view the shareable demo dashboard', async ({ page }) => {
  await page.goto('/demo')

  await expect(page.getByRole('heading', { name: 'SellSpace Minneapolis Northeast', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: "Today's Command Center" }).first()).toBeVisible()

  await page.getByRole('button', { name: /Leads/ }).click()
  await expect(page.getByRole('heading', { name: 'All Leads' })).toBeVisible()

  await page.getByRole('button', { name: 'Pipeline', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sales Pipeline Board' })).toBeVisible()
})

test('operator can navigate and interact with the stateful CRM portal at /app', async ({ page }) => {
  // Pre-seed mock auth session in localStorage before page loads
  await page.addInitScript(() => {
    window.localStorage.setItem('sellspace_auth_session', JSON.stringify({
      user: { id: 'mock-user-uuid-99999', email: 'operator@coworkingspace.ai' },
      workspaceId: 'mock-workspace-uuid-12345'
    }));
  });
  await page.goto('/app')

  // 1. Streamlined 3-Step Workspace Setup Wizard
  await expect(page.getByRole('heading', { name: 'Workspace Setup' })).toBeVisible()

  // Step 1: Workspace & Primary Location
  await page.getByLabel('Company / Brand Name').fill('Austin Space')
  await page.getByLabel('Primary Center Name').fill('Austin Innovation Hub')
  await page.getByLabel('Physical Market / Region').fill('Austin, TX')
  await page.getByLabel('Street Address').fill('100 Main St, Austin, TX')
  await page.getByRole('button', { name: 'Continue' }).click()

  // Step 2: Spaces & Rates
  await page.getByLabel('Total Suites').fill('1')
  await page.getByLabel('Starting Rate ($/mo)').first().fill('1250')
  await page.getByRole('button', { name: 'Continue' }).click()

  // Step 3: Review & Open Workspace
  await page.getByRole('button', { name: 'Open Workspace' }).click()

  // 2. Dashboard KPI assertions
  await expect(page.getByRole('heading', { name: 'Austin Innovation Hub', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: "Today's Command Center" }).first()).toBeVisible()

  // 3. Leads Inbox Navigation
  await page.getByRole('button', { name: /Leads/ }).click()
  await expect(page.getByRole('heading', { name: 'All Leads' })).toBeVisible()

  // Click on Sarah Jenkins and draft email
  await page.getByText('Minneapolis Tech Solutions').click()
  await expect(page.getByRole('heading', { name: 'Sarah Jenkins' })).toBeVisible()
  await page.getByRole('button', { name: 'Draft Email' }).click()
  await expect(page.getByLabel('Reply draft')).toBeVisible()
  await expect(page.getByLabel('Reply draft')).not.toBeEmpty()

  // 4. Kanban Pipeline View
  await page.getByRole('button', { name: 'Pipeline', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sales Pipeline Board' })).toBeVisible()

  // 5. Real Spaces Inventory View
  await page.getByRole('button', { name: 'Spaces', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Workspace Spaces' })).toBeVisible()
  await expect(page.locator('strong').filter({ hasText: 'Private Suite 201' })).toBeVisible()

  // 6. Workspace Settings View
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Workspace Settings' })).toBeVisible()
})

test('demo CRM exposes only real coworking sections with no stubbed CoPilot or Prospector clutter', async ({ page }) => {
  await page.goto('/demo')
  await expect(page.getByRole('button', { name: 'Prospector' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Reviews' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'CoPilot' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'SellSpace CoPilot' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ask CoPilot' })).toHaveCount(0)
})

test('a clean self-hosted browser session works without an external request or maintainer contact', async ({ page, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  const externalRequests: string[] = []
  await page.route('**/*', route => {
    const origin = new URL(route.request().url()).origin
    if (origin === localOrigin) return route.continue()
    externalRequests.push(origin)
    return route.abort()
  })
  for (const path of ['/app', '/demo']) {
    await page.goto(path)
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow')
    await expect(page.locator('head link[rel="canonical"], a[href^="mailto:"]')).toHaveCount(0)
  }
  expect(externalRequests).toEqual([])
})

test('with no public website installed, any other address opens the CRM sign-in', async ({ page }) => {
  test.skip(existsSync(join(process.cwd(), 'src', 'site')), 'This copy serves its own public website.')
  for (const path of ['/', '/pricing', '/legacy']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/app$/)
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  }
})
