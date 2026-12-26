import { expect, test } from '@playwright/test';
import { gotoLocale } from './helpers';
import { staffProfile } from './staff-profile';

/** A decision refused because someone else decided first: the card must show theirs. */
const application = {
  id: '64b000000000000000000801',
  companyName: 'Test Travel Company',
  licenceNo: 'TEST-LIC-1',
  email: 'partner@example.test',
  phone: '+000000000101',
  message: 'We would like to offer your safaris to our guests.',
  status: 'pending',
  appliedAt: '2026-12-01T08:00:00.000Z',
};

test('the card is read again after a refused decision', async ({ page }) => {
  let isTaken = false;
  await page
    .context()
    .addCookies([{ name: 'sa_consent', value: '1', url: 'http://localhost:3100' }]);
  await page.route('**/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/v1/me') {
      const profile = { id: '64b000000000000000000001', name: 'Test Staff 01', role: 'admin' };
      return route.fulfill({ json: { ...profile, email: 'staff01@example.test' } });
    }
    if (path === '/v1/admin/me') return route.fulfill({ json: staffProfile() });
    if (path.endsWith('/reject')) {
      isTaken = true;
      return route.fulfill({ status: 409, json: { statusCode: 409, code: 'ALREADY_DECIDED' } });
    }
    const decided = {
      ...application,
      status: 'approved',
      decidedAt: '2026-12-02T09:00:00.000Z',
      decidedByName: 'Test Staff 02',
    };
    return route.fulfill({ json: [isTaken ? decided : application] });
  });
  await gotoLocale(page, '/admin/partners');
  await page.getByRole('button', { name: 'Reject Test Travel Company' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Reject' }).click();

  await expect(dialog.getByRole('alert')).toContainText('already decided');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  const card = page.getByRole('list', { name: 'Applications' }).getByRole('listitem');
  await expect(card).toContainText('Approved');
  await expect(card.getByRole('button')).toHaveCount(0);
});
