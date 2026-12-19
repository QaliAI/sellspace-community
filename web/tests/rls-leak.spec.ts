import { createClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'

// =============================================================================
// 1. AUTH SHIELD — the app must not render the console to an unauthenticated user
// =============================================================================
test('security guard: unauthenticated /app is intercepted by the login shield', async ({ page }) => {
  await page.goto('/app')
  await page.evaluate(() => window.localStorage.clear())
  await page.reload()

  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()

  await expect(page.getByRole('heading', { name: 'SellSpace AI Onboarding Wizard' })).not.toBeVisible()
  await expect(page.getByRole('heading', { name: /CRM$/ })).not.toBeVisible()
})

// =============================================================================
// 2. TENANT ISOLATION — RLS must block anonymous reads of tenant data.
//
// This is the real test: it uses the public anon key (the same one shipped in
// the browser bundle) with NO authenticated session and tries to read every
// tenant table. With RLS enabled, each read must return zero rows. If RLS is
// off or misconfigured, seeded rows leak and these assertions fail loudly.
//
// It SKIPS (never silently passes) when Supabase env vars are absent, so a
// missing config can't produce a false green check.
// =============================================================================
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || ''
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || ''

const TENANT_TABLES = [
  'leads',
  'locations',
  'inventory',
  'tours',
  'brokers',
  'proposals',
  'tasks',
  'operator_vault',
]

test.describe('tenant isolation (RLS)', () => {
  test.skip(
    !SUPABASE_URL || !SUPABASE_ANON_KEY,
    'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to run the live RLS isolation check.',
  )

  for (const table of TENANT_TABLES) {
    test(`anonymous read of "${table}" returns no rows`, async () => {
      const anon = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
      const { data, error } = await anon.from(table).select('*').limit(50)

      // Either the policy denies the query (error) or it returns zero rows.
      // What must NEVER happen: a successful read that returns tenant data.
      const rowCount = data?.length ?? 0
      expect(
        rowCount,
        `RLS LEAK: anonymous client read ${rowCount} row(s) from "${table}". ` +
          `Enable RLS + policies on this table.${error ? ` (db error: ${error.message})` : ''}`,
      ).toBe(0)
    })
  }
})
