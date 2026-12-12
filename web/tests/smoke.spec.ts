import { expect, test, type Page } from '@playwright/test'

const INQUIRY_ROUTE = '**/api/webhooks/leads?type=inquiry'

async function fillAuditForm(page: Page, company: string) {
  await page.getByLabel('Work email').fill('owner@example.com')
  await page.getByLabel('Space or company').fill(company)
  await page.getByLabel('Current coworking platform').selectOption('Nexudus')
  await page.getByLabel('First workflow to fix').selectOption('Billing and revenue recovery')
}

test('operator can submit the revenue leak audit form when inquiry delivery is configured', async ({ page }) => {
  await page.route(INQUIRY_ROUTE, (route) =>
    route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ delivered: true, channels: ['database'] }) }),
  )
  await page.goto('/')

  // Verify the primary sales headline is visible
  await expect(page.getByRole('heading', { name: /leaking revenue between inquiry and move-in/i })).toBeVisible()

  await page.getByRole('link', { name: 'Get Free Revenue Leak Audit' }).first().click()
  await expect(page.getByRole('heading', { name: 'Free Coworking Revenue Leak Audit' })).toBeVisible()

  await fillAuditForm(page, 'Austin Innovation Hub')
  await page.getByRole('button', { name: 'Request my audit' }).click()

  // Success is shown only after the server reports delivered: true
  await expect(page.getByText('Request saved')).toBeVisible()
})

test('audit form reports failure and shows no success when inquiry delivery is not configured', async ({ page }) => {
  await page.route(INQUIRY_ROUTE, (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ delivered: false, message: 'Inquiry delivery is not configured.' }),
    }),
  )
  await page.goto('/coworking-revenue-leak-audit')

  await fillAuditForm(page, 'Austin Innovation Hub')
  await page.getByRole('button', { name: 'Request my audit' }).click()

  await expect(page.getByText('Inquiry delivery is not configured.')).toBeVisible()
  await expect(page.getByText('Request saved')).toHaveCount(0)
})

test('operator can view the shareable demo dashboard', async ({ page }) => {
  await page.goto('/demo')

  await expect(page.getByRole('heading', { name: 'SellSpace Minneapolis Northeast CRM' })).toBeVisible()
  await expect(page.getByRole('heading', { name: "Today's Command Center" }).first()).toBeVisible()

  await page.getByRole('button', { name: /Leads/ }).click()
  await expect(page.getByRole('heading', { name: 'All Leads' })).toBeVisible()

  await page.getByRole('button', { name: 'Pipeline', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sales Pipeline Board' })).toBeVisible()
})

test('operator can request the revenue leak audit from the dedicated SEO route', async ({ page }) => {
  await page.route(INQUIRY_ROUTE, (route) =>
    route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ delivered: true, channels: ['database'] }) }),
  )
  await page.goto('/coworking-revenue-leak-audit')

  await page.evaluate(() => {
    const eventWindow = window as unknown as { testEvents: unknown[] }
    eventWindow.testEvents = []
    window.addEventListener('sellspace:analytics', (event) => {
      eventWindow.testEvents.push((event as CustomEvent).detail)
    })
  })

  await expect(page.getByRole('heading', { name: 'Free Coworking Revenue Leak Audit' })).toBeVisible()
  await expect(page.locator('form')).toHaveAttribute('action', '/api/revenue-leak-audit')
  await expect(page.locator('form')).toHaveAttribute('method', 'post')

  await fillAuditForm(page, 'Downtown Coworking')
  await page.getByRole('button', { name: 'Request my audit' }).click()

  await expect(page.getByText('Request saved')).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(() => {
        const eventWindow = window as unknown as { testEvents: Array<{ event?: string; placement?: string }> }
        return eventWindow.testEvents.some(
          (event) => event.event === 'audit_form_submit' && event.placement === 'audit_route',
        )
      }),
    )
    .toBe(true)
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
  await page.getByRole('button', { name: 'Continue' }).click()

  // Step 3: Review & Open Workspace
  await page.getByRole('button', { name: 'Open Workspace' }).click()

  // 2. Dashboard KPI assertions
  await expect(page.getByRole('heading', { name: 'Austin Innovation Hub CRM' })).toBeVisible()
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

test.describe('legacy audit form at /legacy', () => {
  async function submitLegacyForm(page: Page) {
    await page.goto('/legacy')
    const form = page.locator('form[action="/api/revenue-leak-audit"]')
    await form.scrollIntoViewIfNeeded()
    await form.getByLabel('Work email').fill('owner@example.com')
    await form.getByLabel('Space or company').fill('Downtown Coworking')
    await form.getByRole('button', { name: /Request my audit/ }).click()
    return form
  }

  test('shows success only after the server reports delivered', async ({ page }) => {
    await page.route(INQUIRY_ROUTE, (route) =>
      route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ delivered: true, channels: ['database'] }) }),
    )
    await submitLegacyForm(page)
    await expect(page.getByText(/Request saved/)).toBeVisible()
  })

  test('shows an error and no success when delivery is not configured', async ({ page }) => {
    await page.route(INQUIRY_ROUTE, (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ delivered: false, message: 'Inquiry delivery is not configured.' }),
      }),
    )
    await submitLegacyForm(page)
    await expect(page.getByText('Inquiry delivery is not configured.')).toBeVisible()
    await expect(page.getByText(/Request saved|Got it/)).toHaveCount(0)
  })

  test('shows an error and no success when the network request fails', async ({ page }) => {
    await page.route(INQUIRY_ROUTE, (route) => route.abort())
    await submitLegacyForm(page)
    await expect(page.getByText(/Could not send your request/)).toBeVisible()
    await expect(page.getByText(/Request saved|Got it/)).toHaveCount(0)
  })
})

const OUTCOMES = [
  { name: 'database and email', body: { delivered: true, channels: ['email', 'database'] }, kind: 'both', text: /Request saved/, forbidden: /Request not saved/ },
  { name: 'database only', body: { delivered: true, channels: ['database'] }, kind: 'database', text: /No email notification was sent/, forbidden: /Request not saved/ },
  { name: 'email only', body: { delivered: true, channels: ['email'] }, kind: 'email', text: /nothing was stored/, forbidden: /Request saved/ },
] as const

for (const surface of [
  { label: 'primary audit form', path: '/coworking-revenue-leak-audit', form: 'form' },
  { label: 'legacy audit form', path: '/legacy', form: 'form[action="/api/revenue-leak-audit"]' },
]) {
  test.describe(`${surface.label}: delivery outcome wording`, () => {
    async function submit(page: Page) {
      await page.goto(surface.path)
      const form = page.locator(surface.form)
      await form.scrollIntoViewIfNeeded()
      await form.getByLabel('Work email').fill('owner@example.com')
      await form.getByLabel('Space or company').fill('Downtown Coworking')
      await form.getByRole('button', { name: /Request my audit/ }).click()
    }

    for (const outcome of OUTCOMES) {
      test(`reports ${outcome.name} accurately`, async ({ page }) => {
        await page.route(INQUIRY_ROUTE, (route) =>
          route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(outcome.body) }),
        )
        await submit(page)
        const box = page.getByTestId('inquiry-outcome')
        await expect(box).toBeVisible()
        await expect(box).toHaveAttribute('data-outcome', outcome.kind)
        await expect(box).toContainText(outcome.text)
        await expect(box).not.toContainText(outcome.forbidden)
        await expect(box).not.toContainText(/emailed to|delivered to your inbox/i)
      })
    }

    test('reports neither channel as a failure with no outcome box', async ({ page }) => {
      await page.route(INQUIRY_ROUTE, (route) =>
        route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ delivered: false, message: 'Inquiry delivery is not configured. Nothing was saved or emailed.' }),
        }),
      )
      await submit(page)
      await expect(page.getByText('Nothing was saved or emailed.')).toBeVisible()
      await expect(page.getByTestId('inquiry-outcome')).toHaveCount(0)
    })
  })
}

test('no-JavaScript redirect with email only does not claim the request was saved', async ({ page }) => {
  await page.goto('/coworking-revenue-leak-audit?submitted=1&channels=email')
  const box = page.getByTestId('inquiry-outcome')
  await expect(box).toHaveAttribute('data-outcome', 'email')
  await expect(box).toContainText(/nothing was stored/)
})

test('public pages do not claim Stripe Connect billing or Kisi access sync', async ({ page }) => {
  for (const path of ['/legacy', '/coworking-revenue-leak-audit', '/']) {
    await page.goto(path)
    const text = await page.locator('body').innerText()
    expect(text, path).not.toMatch(/Stripe Connect/i)
    expect(text, path).not.toMatch(/syncs directly via Kisi/i)
    expect(text, path).not.toMatch(/on top of OfficeRnD, Nexudus, Stripe/i)
  }
})

test('demo CRM exposes only real coworking sections with no stubbed CoPilot or Prospector clutter', async ({ page }) => {
  await page.goto('/demo')
  await expect(page.getByRole('button', { name: 'Prospector' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Reviews' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'CoPilot' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'SellSpace CoPilot' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ask CoPilot' })).toHaveCount(0)
})

test('the Community Edition page reflects Apache-2.0 open-source distribution', async ({ page }) => {
  await page.goto('/community')
  const text = await page.locator('body').innerText()
  expect(text).toMatch(/Apache[- ]2\.0|Apache License 2\.0/i)
  await expect(page.getByRole('heading', { name: 'SellSpace Community' })).toBeVisible()
  await expect(page.getByRole('link', { name: /View Source on GitHub/i })).toBeVisible()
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
  for (const path of ['/', '/app', '/demo', '/community']) {
    await page.goto(path)
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow')
    await expect(page.locator('head link[rel="canonical"], a[href^="mailto:"]')).toHaveCount(0)
  }
  expect(externalRequests).toEqual([])
})
