import { expect, test } from '@playwright/test'
import * as path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

test('generate realistic application screenshots for documentation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })

  const releaseScreenshotsDir = process.env.UPDATE_SCREENSHOTS === '1'
    ? path.resolve(__dirname, '../../docs/release/screenshots')
    : test.info().outputPath('screenshots')

  const saveScreenshot = async (filename: string) => {
    await page.screenshot({ path: path.join(releaseScreenshotsDir, filename), type: 'jpeg', quality: 88 })
  }

  // Go to /demo which loads the clean SellSpace Community CRM demo workspace
  await page.goto('/demo')
  await expect(page.getByRole('heading', { name: 'SellSpace Minneapolis Northeast', exact: true })).toBeVisible()
  // Wait for the sidebar logo image, so it is in every screenshot.
  await page.waitForFunction(() => {
    const logo = document.querySelector<HTMLImageElement>('.sidebar-brand img')
    return Boolean(logo?.complete && logo.naturalWidth > 0)
  })
  await saveScreenshot('after-desktop-dashboard.jpg')

  // Leads Inbox & Lead Detail
  await page.getByRole('button', { name: /Leads/ }).click()
  await expect(page.getByRole('heading', { name: 'All Leads' })).toBeVisible()
  await page.getByText('Minneapolis Tech Solutions').first().click()
  await expect(page.getByRole('heading', { name: 'Sarah Jenkins' })).toBeVisible()
  await saveScreenshot('after-desktop-lead-detail.jpg')

  // Sales Pipeline Board
  await page.getByRole('button', { name: 'Pipeline', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sales Pipeline Board' })).toBeVisible()
  await saveScreenshot('after-desktop-pipeline.jpg')

  // Spaces Inventory
  await page.getByRole('button', { name: 'Spaces', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Workspace Spaces' })).toBeVisible()
  await saveScreenshot('after-desktop-spaces.jpg')

  // Integration Status
  await page.getByRole('button', { name: 'Integrations', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Connected Coworking Software Stack' })).toBeVisible()
  await page.getByRole('button', { name: 'Status of every integration' }).click()
  await expect(page.getByRole('heading', { name: 'Integration status' })).toBeVisible()
  await saveScreenshot('after-desktop-integration-status.jpg')
})
