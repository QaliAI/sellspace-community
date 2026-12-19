import { expect, test, type Page } from '@playwright/test'

async function openLead(page: Page, name: string) {
  await page.getByRole('button', { name: 'Leads', exact: true }).click()
  await page.getByRole('row', { name: new RegExp(name) }).click()
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/demo')
  await expect(page.getByText('1 unanswered', { exact: true })).toBeVisible()
})

test('notes and drafts keep inquiries unanswered until staff confirm a reply', async ({ page }) => {
  await openLead(page, 'Elena Morales')
  await page.getByLabel('New note').fill('Internal only. Waiting for pricing.')
  await page.getByRole('button', { name: 'Save note' }).click()
  await page.getByRole('button', { name: 'Draft Email' }).click()
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
  await expect(page.getByText('1 unanswered', { exact: true })).toBeVisible()
  await openLead(page, 'Elena Morales')
  await page.getByRole('button', { name: 'Mark replied' }).click()
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
  await expect(page.getByText('All answered', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText('1 unanswered', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('crm_leads'))).toBeNull()
})

test('changing the import destination cannot change a lead’s preferred location', async ({ page }) => {
  await page.locator('#crm-location-select').selectOption({ index: 1 })
  await expect(page.getByText(/May 29.*All locations/)).toBeVisible()
  await openLead(page, 'Sarah Jenkins')
  await page.getByRole('button', { name: 'Draft Email' }).click()
  const copy = await page.getByLabel('Reply draft').inputValue()
  expect(copy).toContain('Northeast')
  expect(copy).not.toMatch(/Downtown|June|2:00 PM|suites opening/i)
})

test('tour completion, drafting, and recording delivery are separate actions', async ({ page }) => {
  await page.getByRole('button', { name: 'Tours', exact: true }).click()
  await page.getByRole('button', { name: 'Log Tour Outcome' }).click()
  await page.getByRole('button', { name: 'Complete tour' }).click()
  await openLead(page, 'Marcus Holloway')
  await expect(page.getByLabel('Pipeline stage')).toHaveValue('Tour Completed')
  await expect(page.getByText('MULTI-OPTION PROPOSAL', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Create Multi-Tier Quote' }).click()
  await page.locator('#betterPriceInput').fill('1100.25')
  await page.getByRole('button', { name: 'Save draft', exact: true }).click()
  await expect(page.getByText('$1100.25/mo', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Pipeline stage')).toHaveValue('Tour Completed')
  const download = page.waitForEvent('download')
  await page.getByRole('button', {name:'Download PDF'}).first().click()
  const pdf = await download
  expect(pdf.suggestedFilename()).toMatch(/Marcus-Holloway.pdf$/)
  const { readFile } = await import('node:fs/promises')
  expect((await readFile(await pdf.path())).subarray(0,5).toString()).toBe('%PDF-')
  await expect(page.getByLabel('Pipeline stage')).toHaveValue('Tour Completed')
  await page.getByRole('button', { name: 'Mark as sent externally' }).click()
  await expect(page.getByLabel('Pipeline stage')).toHaveValue('Agreement/Proposal Sent')
  await expect(page.getByRole('button', { name: 'Mark as sent externally' })).toHaveCount(0)
})

test('space CSV keeps cents and zero, and rejects the entire file on a missing rate', async ({ page }) => {
  await page.getByRole('button', { name: 'Spaces', exact: true }).click()
  const upload = (data: string) => page.locator('input[type=file]').first().setInputFiles({
    name: 'inventory.csv', mimeType: 'text/csv', buffer: Buffer.from(data),
  })
  const rows = 'Name,Type,Capacity,Status,Price\nTest A,Private Office,2,Available,"$1,200"\nTest B,Private Office,3,Occupied,0\nTest C,Private Office,2,Available,1299.95'
  await upload(rows + '\nTest D,Private Office,3,Occupied,')
  await expect(page.getByText(/No spaces imported.*Row 5/)).toBeVisible()
  await expect(page.getByText('Test A', { exact: true })).toHaveCount(0)
  await upload(rows)
  for (const [name, price] of [['Test A', '$1,200/mo'], ['Test B', '$0/mo'], ['Test C', '$1,299.95/mo']]) {
    await expect(page.locator('.crm-space-card').filter({ hasText: name })).toContainText(price)
  }
})

test('walkthrough advances through real workspace views and closes', async ({page}) => {
  await page.getByRole('button',{name:'Start walkthrough'}).click()
  const guide = page.getByLabel('Guided demo')
  await expect(guide).toContainText('Plan your day')
  await guide.getByText('Next').click()
  await expect(page.getByRole('row',{name:/Elena Morales/})).toBeVisible()
  await guide.getByText('Next').click()
  await expect(page.getByText('Subscribe to tour calendar')).toBeVisible()
  await guide.getByText('Close guide').click()
  await expect(guide).toHaveCount(0)
})
