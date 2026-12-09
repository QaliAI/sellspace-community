/* global process, console, document, window */
// Captures the demo CRM at desktop, laptop and mobile widths for visual QA.
// Usage: node scripts/capture-crm-screens.mjs <outDir> [baseUrl]
// The demo workspace is synthetic; nothing here touches real data.
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const outDir = path.resolve(process.argv[2] || 'test-results/crm-screens')
const baseUrl = process.argv[3] || 'http://127.0.0.1:5173'
mkdirSync(outDir, { recursive: true })

const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'laptop', width: 1280, height: 720 },
  { name: 'mobile', width: 390, height: 844 },
]
const tabs = ['Dashboard', 'Leads', 'Pipeline', 'Tours', 'Integrations', 'Settings']

const browser = await chromium.launch()
for (const vp of viewports) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
  const page = await context.newPage()
  await page.goto(`${baseUrl}/demo`)
  await page.waitForTimeout(1500)
  for (const tab of tabs) {
    try {
      const button = page.locator(`button[aria-label="${tab}"]`).first()
      await button.evaluate(node => node.click())
      await page.waitForTimeout(600)
      await page.screenshot({ path: path.join(outDir, `${vp.name}-${tab.toLowerCase()}.jpg`), type: 'jpeg', quality: 72 })
      if (tab === 'Leads') {
        const row = page.getByText('Minneapolis Tech Solutions').first()
        if (await row.count()) {
          await row.click()
          await page.waitForTimeout(600)
          await page.screenshot({ path: path.join(outDir, `${vp.name}-lead-detail.jpg`), type: 'jpeg', quality: 72 })
        }
      }
    } catch (error) {
      console.warn(`skip ${vp.name}/${tab}: ${error.message.split('\n')[0]}`)
    }
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  console.log(`${vp.name}: horizontal overflow px = ${overflow}`)
  await context.close()
}
await browser.close()
console.log(`saved to ${outDir}`)
