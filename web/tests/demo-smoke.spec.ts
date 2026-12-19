import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1080 })
  await page.addInitScript(() => {
    window.localStorage.setItem('sellspace_onboarding_complete', 'true')
    window.localStorage.setItem(
      'sellspace_auth_session',
      JSON.stringify({
        user: { id: 'mock-user-uuid-99999', email: 'operator@coworkingspace.ai' },
        workspaceId: 'mock-workspace-uuid-12345',
      }),
    )
  })
})

test('operator can navigate across all 9 real CRM sections cleanly', async ({ page }) => {
  await page.goto('/app')

  // 1. Today Dashboard
  await expect(page.getByRole('heading', { name: 'SellSpace Minneapolis Northeast', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: "Today's Command Center" }).first()).toBeVisible()

  // 2. Leads Inbox
  await page.getByRole('button', { name: /Leads/ }).click()
  await expect(page.getByRole('heading', { name: 'All Leads' })).toBeVisible()
  await page.getByText('Minneapolis Tech Solutions').click()
  await expect(page.getByRole('heading', { name: 'Sarah Jenkins' })).toBeVisible()

  // 3. Pipeline Board
  await page.getByRole('button', { name: 'Pipeline', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sales Pipeline Board' })).toBeVisible()

  // 4. Tour Calendar
  await page.getByRole('button', { name: /Tours/ }).click()
  await expect(page.getByRole('heading', { name: 'Month view: May 2026' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tours Registry' })).toBeVisible()

  // 5. Spaces Inventory (real add/status controls, no fake sync)
  await page.getByRole('button', { name: 'Spaces', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Workspace Spaces' })).toBeVisible()
  await expect(page.locator('strong').filter({ hasText: 'Private Office 101 (The Vault)' })).toBeVisible()
  await page.getByRole('button', { name: '+ Add space' }).click()
  await page.getByPlaceholder('e.g. Private Office 204').fill('Private Office 309')
  await page.getByLabel('Monthly rate ($/mo)').fill('1250')
  await page.getByRole('button', { name: 'Save space' }).click()
  await expect(page.locator('strong').filter({ hasText: 'Private Office 309' })).toBeVisible()

  // 6. Team
  await page.getByRole('button', { name: 'Team', exact: true }).click()
  await expect(page.getByRole('heading', { name: /Team/i })).toBeVisible()

  // 7. Import & Migration
  await page.getByRole('button', { name: 'Import & Migration' }).click()
  await expect(page.getByRole('heading', { name: 'CSV Import & Migration' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Load sample CSV' })).toBeVisible()

  // 8. Integrations
  await page.getByRole('button', { name: 'Integrations' }).click()
  await expect(page.getByRole('heading', { name: 'Connected Coworking Software Stack' })).toBeVisible()

  // 9. Settings
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Workspace Settings' })).toBeVisible()
})
