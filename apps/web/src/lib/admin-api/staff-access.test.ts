import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PERMISSIONS, permissionsFor } from '@safeadventures/shared';
import {
  accessFromProfile,
  fetchStaffAccess,
  SAMPLE_STAFF,
  type StaffAccess,
} from './staff-access.ts';

const me = {
  id: '64b000000000000000000001',
  name: 'Test Staff 01',
  email: 'staff01@example.test',
  staffRole: 'reservations' as const,
  permissions: permissionsFor('reservations'),
};

test('a staff member has the role and permissions the API names', () => {
  assert.deepEqual(accessFromProfile(200, me), { status: 'allowed', staff: me });
  const owner = { ...me, staffRole: 'owner', permissions: [...PERMISSIONS] };
  assert.deepEqual(accessFromProfile(200, owner), { status: 'allowed', staff: owner });
});

test('401 means signed out, and 403 means not staff', () => {
  assert.deepEqual(accessFromProfile(401, null), { status: 'signedOut' });
  assert.deepEqual(accessFromProfile(403, null), { status: 'noAccess' });
});

test('a server error or an unreadable answer is not treated as signed out', () => {
  assert.deepEqual(accessFromProfile(500, null), { status: 'error' });
  assert.deepEqual(accessFromProfile(200, { role: 'admin' }), { status: 'error' });
  assert.deepEqual(accessFromProfile(200, { ...me, staffRole: 'driver' }), { status: 'error' });
  assert.deepEqual(accessFromProfile(200, { ...me, permissions: undefined }), { status: 'error' });
});

/** Replaces fetch for one test and counts the requests the code makes. */
function stubFetch(
  status: number,
  body: unknown = null,
): { requests: string[]; restore: () => void } {
  const original = globalThis.fetch;
  const requests: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    requests.push(String(input));
    return new Response(body === null ? null : JSON.stringify(body), { status });
  }) as typeof fetch;
  return { requests, restore: () => (globalThis.fetch = original) };
}

test('a sample-data build with no API behind it shows the sample owner', async () => {
  process.env.NEXT_PUBLIC_ADMIN_DATA = 'mock';
  const stub = stubFetch(502);
  try {
    assert.deepEqual(await fetchStaffAccess(), { status: 'allowed', staff: SAMPLE_STAFF });
    assert.equal(SAMPLE_STAFF.staffRole, 'owner');
    assert.deepEqual(SAMPLE_STAFF.permissions, [...PERMISSIONS]);
  } finally {
    stub.restore();
    delete process.env.NEXT_PUBLIC_ADMIN_DATA;
  }
});

test('a sample-data build still uses the role, sign-out or refusal the API answers', async () => {
  process.env.NEXT_PUBLIC_ADMIN_DATA = 'mock';
  const answers: Array<[number, unknown, StaffAccess]> = [
    [200, me, { status: 'allowed', staff: me }],
    [401, null, { status: 'signedOut' }],
    [403, null, { status: 'noAccess' }],
  ];
  try {
    for (const [status, body, expected] of answers) {
      const stub = stubFetch(status, body);
      try {
        assert.deepEqual(await fetchStaffAccess(), expected, String(status));
      } finally {
        stub.restore();
      }
    }
  } finally {
    delete process.env.NEXT_PUBLIC_ADMIN_DATA;
  }
});

test('a normal build with no API shows the error, never the sample owner', async () => {
  delete process.env.NEXT_PUBLIC_ADMIN_DATA;
  const stub = stubFetch(502);
  try {
    assert.deepEqual(await fetchStaffAccess(), { status: 'error' });
    assert.deepEqual(stub.requests, ['/v1/admin/me']);
  } finally {
    stub.restore();
  }
});
