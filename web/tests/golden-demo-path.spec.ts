import { expect, test } from '@playwright/test'

test('operator can complete setup wizard, toggle demo mode, import CSV, and rollback snapshot', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1080 })

  await page.addInitScript(() => {
    window.localStorage.setItem(
      'sellspace_auth_session',
      JSON.stringify({
        user: { id: 'mock-user-uuid-99999', email: 'operator@coworkingspace.ai' },
        workspaceId: 'mock-workspace-uuid-12345',
      }),
    )
  })

  await page.goto('/app')
  await page.evaluate(() => {
    const session = window.localStorage.getItem('sellspace_auth_session')
    window.localStorage.clear()
    if (session) {
      window.localStorage.setItem('sellspace_auth_session', session)
    }
  })
  await page.reload()

  // 1. Streamlined 3-Step Workspace Setup Wizard
  await expect(page.getByRole('heading', { name: 'Workspace Setup' })).toBeVisible()
  await page.getByLabel('Company / Brand Name').fill('Austin Space')
  await page.getByLabel('Primary Center Name').fill('Austin Innovation Hub')
  await page.getByLabel('Physical Market / Region').fill('Austin, TX')
  await page.getByLabel('Street Address').fill('100 Main St, Austin, TX')
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page.getByText('Step 2 of 3')).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page.getByText('Step 3 of 3')).toBeVisible()
  await page.getByRole('button', { name: 'Open Workspace' }).click()

  // 2. Active Workspace Dashboard
  await expect(page.getByRole('heading', { name: 'Austin Innovation Hub', exact: true })).toBeVisible()

  // 3. Toggle Demo Presentation Mode
  await page.getByRole('button', { name: 'Load sample data' }).click()
  await expect(page.getByRole('button', { name: 'Sample data', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'SellSpace Minneapolis Northeast', exact: true })).toBeVisible()

  // 4. CSV import, then undo it
  await page.getByRole('button', { name: 'Import & Migration' }).click()
  await expect(page.getByRole('heading', { name: 'CSV Import & Migration' })).toBeVisible()

  page.on('dialog', async dialog => {
    await dialog.accept()
  })

  await page.getByRole('button', { name: 'Load sample CSV' }).click()
  await expect(page.getByText('Match your columns to SellSpace fields')).toBeVisible()

  await page.getByRole('button', { name: 'Preview import' }).click()
  await expect(page.getByText('Staged Records Validation Preview')).toBeVisible()

  await page.getByRole('button', { name: /Final CRM Import/ }).click()
  await expect(page.getByRole('heading', { name: 'Import Complete' })).toBeVisible()

  await page.getByRole('button', { name: 'Undo import' }).first().click()
  await expect(page.getByText(/Restored \d+ leads and \d+ tours\./)).toBeVisible()
})
