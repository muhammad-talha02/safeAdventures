/** Who is using the admin, as `GET /v1/admin/me` answers it. */
import { meSchema, permissionsFor, type Me } from '@safeadventures/shared';
import { authFetch } from '../session.ts';

export type StaffAccess =
  | { status: 'allowed'; staff: Me }
  | { status: 'signedOut' }
  | { status: 'noAccess' }
  | { status: 'error' };

export function accessFromProfile(httpStatus: number, body: unknown): StaffAccess {
  if (httpStatus === 401) return { status: 'signedOut' };
  if (httpStatus === 403) return { status: 'noAccess' };
  const staff = meSchema.safeParse(body);
  if (httpStatus !== 200 || !staff.success) return { status: 'error' };
  return { status: 'allowed', staff: staff.data };
}

/** Who the admin shows as signed in when it runs on sample data with no API behind it. */
export const SAMPLE_STAFF: Me = {
  id: '64b000000000000000000001',
  name: 'Sample Owner',
  email: 'owner@example.test',
  staffRole: 'owner',
  permissions: permissionsFor('owner'),
};

export async function fetchStaffAccess(): Promise<StaffAccess> {
  const access = await askApi();
  // A sample-data build (e2e, the Vercel preview) may have no API behind it. When nothing
  // answers, it shows the sample owner; an answer from an API or a test always wins. Production
  // builds refuse the flag (assertMockDataAllowed), and the check is written out so they drop this.
  if (access.status === 'error' && process.env.NEXT_PUBLIC_ADMIN_DATA === 'mock') {
    return { status: 'allowed', staff: SAMPLE_STAFF };
  }
  return access;
}

async function askApi(): Promise<StaffAccess> {
  try {
    const response = await authFetch('/v1/admin/me');
    const body: unknown = response.ok ? await response.json() : null;
    return accessFromProfile(response.status, body);
  } catch {
    return { status: 'error' };
  }
}
