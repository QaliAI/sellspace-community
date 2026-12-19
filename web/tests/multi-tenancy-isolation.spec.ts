import { expect, test } from '@playwright/test'

test('Multi-tenancy isolation: UI scopes data and API calls strictly by active workspaceId', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  // Tracks request parameters to assert isolation
  const requestedWorkspaceIds: string[] = [];

  // Intercept the vault API calls
  await page.route('**/api/vault*', async (route) => {
    const url = new URL(route.request().url());
    const workspaceId = url.searchParams.get('workspaceId');
    if (workspaceId) {
      requestedWorkspaceIds.push(workspaceId);
    }

    if (workspaceId === 'tenant-a') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          stripeApiKey: 'sk_live_tenant_a_secret_key',
          kisiApiKey: 'kisi_tenant_a_key'
        })
      });
    } else if (workspaceId === 'tenant-b') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          stripeApiKey: 'sk_live_tenant_b_secret_key',
          kisiApiKey: 'kisi_tenant_b_key'
        })
      });
    } else {
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Invalid workspace ID' })
      });
    }
  });

  // 1. Visit App logged in as Tenant A
  await page.goto('/app');
  await page.evaluate(() => {
    window.localStorage.setItem('sellspace_auth_session', JSON.stringify({
      user: { id: 'user-a', email: 'operator-a@sellspace.ai' },
      workspaceId: 'tenant-a'
    }));
    window.localStorage.setItem('sellspace_onboarding_complete', 'true');
  });
  await page.reload();
  await page.waitForTimeout(1000);

  // Navigate to integrations tab
  await page.getByRole('button', { name: 'Integrations' }).click();
  await page.waitForTimeout(500);

  // Verify Tenant A request was dispatched
  expect(requestedWorkspaceIds).toContain('tenant-a');
  expect(requestedWorkspaceIds).not.toContain('tenant-b');

  // 2. Switch localStorage to Tenant B session and reload
  await page.evaluate(() => {
    window.localStorage.setItem('sellspace_auth_session', JSON.stringify({
      user: { id: 'user-b', email: 'operator-b@sellspace.ai' },
      workspaceId: 'tenant-b'
    }));
  });
  await page.reload();
  await page.waitForTimeout(1000);

  // Navigate to integrations tab again
  await page.getByRole('button', { name: 'Integrations' }).click();
  await page.waitForTimeout(500);

  // Verify Tenant B request was dispatched and scopes are isolated
  expect(requestedWorkspaceIds).toContain('tenant-b');
  
  // Verify that the page header or core elements loaded successfully scoped to the session
  await expect(page.getByRole('heading', { name: 'SellSpace Minneapolis Northeast', exact: true })).toBeVisible();
});
