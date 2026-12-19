import { expect, test } from '@playwright/test'

test('keyboard command palette and shortcuts navigate cleanly across real CRM sections', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })

  await page.goto('/app')
  await page.evaluate(() => {
    window.localStorage.setItem(
      'sellspace_auth_session',
      JSON.stringify({
        user: { id: 'mock-user-uuid-99999', email: 'operator@coworkingspace.ai' },
        workspaceId: 'mock-workspace-uuid-12345',
      }),
    )
    window.localStorage.setItem('sellspace_onboarding_complete', 'true')
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'SellSpace Minneapolis Northeast', exact: true })).toBeVisible()

  // Open Command Palette via Ctrl+K
  await page.keyboard.press('Control+k')
  const search = page.getByPlaceholder('Search leads, sections, or actions...')
  await expect(search).toBeVisible()

  // Confirm fake SMS blast and Kisi Master Lockout commands are gone
  await expect(page.getByText(/Master Lockout|SMS Blast/i)).toHaveCount(0)

  // Quick jump to Spaces via command palette
  await search.fill('Spaces')
  await page.getByRole('button', { name: /Go to Spaces/ }).click()
  await expect(page.getByRole('heading', { name: 'Workspace Spaces' })).toBeVisible()

  // Search a real lead directly from Command Palette
  await page.keyboard.press('Control+k')
  await page.getByPlaceholder('Search leads, sections, or actions...').fill('Sarah')
  await page.getByRole('button', { name: /Sarah Jenkins/ }).click()
  await expect(page.getByRole('heading', { name: 'Sarah Jenkins' })).toBeVisible()

  // Open & close Keyboard Shortcuts modal with '?' and Escape
  await page.keyboard.press('Shift+?')
  await expect(page.getByRole('heading', { name: 'Keyboard Shortcuts' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: 'Keyboard Shortcuts' })).not.toBeVisible()
})
