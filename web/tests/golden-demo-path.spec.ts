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
  await expect(page.getByRole('heading', { name: 'Austin Innovation Hub CRM' })).toBeVisible()

  // 3. Toggle Demo Presentation Mode
  await page.getByRole('button', { name: 'Enable Demo' }).click()
  await expect(page.getByRole('button', { name: 'Demo Mode' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'SellSpace Austin Downtown CRM' })).toBeVisible()

  // 4. CSV Import & Rollback Snapshot
  await page.getByRole('button', { name: 'Import & Migration' }).click()
  await expect(page.getByRole('heading', { name: 'CSV Import & Migration' })).toBeVisible()

  page.on('dialog', async dialog => {
    await dialog.accept()
  })

  await page.getByRole('button', { name: 'Load sample CSV' }).click()
  await expect(page.getByText('Align Spreadsheet Columns to CRM Fields')).toBeVisible()

  await page.getByRole('button', { name: /Generate Staged Import Preview/ }).click()
  await expect(page.getByText('Staged Records Validation Preview')).toBeVisible()

  await page.getByRole('button', { name: /Final CRM Import/ }).click()
  await expect(page.getByRole('heading', { name: 'Import Complete' })).toBeVisible()

  await page.getByRole('button', { name: 'Revert Snapshot' }).first().click()
  await expect(page.getByText(/Restored \d+ leads and \d+ tours\. Rollback complete/)).toBeVisible()
})
