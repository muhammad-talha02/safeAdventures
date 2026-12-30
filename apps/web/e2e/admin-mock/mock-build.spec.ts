import { expect, test } from '@playwright/test';
import { gotoLocale } from '../helpers';
import { signInAsStaff } from './admin-session';

test('the mock build serves the admin from its own server, marked as sample data', async ({
  page,
  baseURL,
}) => {
  await signInAsStaff(page);
  await gotoLocale(page, '/admin');
  // The mock build has a dashboard, so /admin stays where it is.
  await expect(page).toHaveURL(/\/en\/admin$/);
  expect(new URL(page.url()).origin).toBe(new URL(baseURL ?? '').origin);
  await expect(page.getByText('Sample data.')).toBeVisible();
});

test('with no API behind it, the mock build still opens the admin as the sample owner', async ({
  page,
}) => {
  // As on a Vercel preview: nothing answers /v1, so the proxy fails every request.
  await page
    .context()
    .addCookies([{ name: 'sa_consent', value: '1', url: 'http://localhost:3101' }]);
  await page.route('**/v1/**', (route) => route.fulfill({ status: 502, json: {} }));
  await gotoLocale(page, '/admin');
  await expect(page.getByText('Sample data.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Good \w+, Sample/);
  await expect(page.getByRole('region', { name: 'Today’s departures', exact: true })).toBeVisible();
});
