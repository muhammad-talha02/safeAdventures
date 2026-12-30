import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  ADMIN_MODULES,
  assertMockDataAllowed,
  mockBuildFolders,
  moduleSource,
} from './registry.ts';

const production = { NODE_ENV: 'production', NEXT_PUBLIC_ADMIN_DATA: 'mock' };

test('a production build refuses mock data', () => {
  assert.throws(() => assertMockDataAllowed(production), /mock/i);
});

test('the e2e opt-in allows a production build with mock data', () => {
  assert.doesNotThrow(() => assertMockDataAllowed({ ...production, ADMIN_ALLOW_MOCK_BUILD: '1' }));
});

test('the live site refuses mock data even with the opt-in', () => {
  assert.throws(
    () =>
      assertMockDataAllowed({
        ...production,
        ADMIN_ALLOW_MOCK_BUILD: '1',
        VERCEL_ENV: 'production',
      }),
    /mock/i,
  );
});

test('development and builds without mock data are never refused', () => {
  assert.doesNotThrow(() => assertMockDataAllowed({ ...production, NODE_ENV: 'development' }));
  assert.doesNotThrow(() => assertMockDataAllowed({ NODE_ENV: 'production' }));
});

test('only development may skip the check: any other environment is treated as a build', () => {
  for (const NODE_ENV of ['test', 'staging', undefined]) {
    assert.throws(() => assertMockDataAllowed({ ...production, NODE_ENV }), /mock/i, NODE_ENV);
  }
});

test('every module is live in a normal build', () => {
  for (const adminModule of ADMIN_MODULES)
    assert.equal(moduleSource(adminModule, false), 'live', adminModule);
});

test('a mock build never reaches the API, live modules included', () => {
  for (const adminModule of ADMIN_MODULES)
    assert.equal(moduleSource(adminModule, true), 'mock', adminModule);
});

/** The variables a check reads, recorded as it runs on the given values. */
function variablesRead(
  check: (env: Record<string, string | undefined>) => void,
  values: Record<string, string>,
) {
  const read = new Set<string>();
  const env = new Proxy(values, {
    get(target, name) {
      if (typeof name === 'string') read.add(name);
      return Reflect.get(target, name);
    },
  });
  try {
    check(env);
  } catch {
    // Only the names read matter here.
  }
  return [...read];
}

test('turbo passes every variable the mock-data check reads to the build', () => {
  // Turborepo (the build on Vercel) hides from a task every variable not listed in turbo.json, so a
  // missing name made the preview build refuse mock data although ADMIN_ALLOW_MOCK_BUILD was set.
  const turbo = JSON.parse(
    readFileSync(new URL('../../../../../turbo.json', import.meta.url), 'utf8'),
  ) as {
    tasks: { build: { env?: string[] } };
  };
  const listed = turbo.tasks.build.env ?? [];
  const passes = (name: string) =>
    listed.some((entry) =>
      entry.endsWith('*') ? name.startsWith(entry.slice(0, -1)) : entry === name,
    );
  const read = variablesRead(assertMockDataAllowed, {
    NODE_ENV: 'production',
    NEXT_PUBLIC_ADMIN_DATA: 'mock',
    ADMIN_ALLOW_MOCK_BUILD: '1',
    VERCEL_ENV: 'preview',
  });
  // NODE_ENV is set by Next.js itself, not passed in by turbo.
  const needed = read.filter((name) => name !== 'NODE_ENV');
  assert.deepEqual(
    needed.filter((name) => !passes(name)),
    [],
  );
  assert.ok(needed.includes('ADMIN_ALLOW_MOCK_BUILD') && needed.includes('VERCEL_ENV'));
});

test('a Vercel preview with mock data builds where Vercel looks for it', () => {
  // Vercel reads .next/routes-manifest.json, so a preview built into .next-mock failed to deploy.
  const preview = {
    NEXT_PUBLIC_ADMIN_DATA: 'mock',
    ADMIN_ALLOW_MOCK_BUILD: '1',
    VERCEL_ENV: 'preview',
  };
  assert.deepEqual(mockBuildFolders(preview), { distDir: '.next', tsconfigPath: 'tsconfig.json' });
  assert.deepEqual(mockBuildFolders({}), { distDir: '.next', tsconfigPath: 'tsconfig.json' });
});

test('only the e2e mock build, run beside the normal one, keeps its own folder', () => {
  const e2e = {
    NEXT_PUBLIC_ADMIN_DATA: 'mock',
    ADMIN_ALLOW_MOCK_BUILD: '1',
    E2E_SEPARATE_BUILD: '1',
  };
  assert.deepEqual(mockBuildFolders(e2e), {
    distDir: '.next-mock',
    tsconfigPath: 'tsconfig.mock.json',
  });
  // The flag alone, without mock data, changes nothing.
  assert.deepEqual(mockBuildFolders({ E2E_SEPARATE_BUILD: '1' }), {
    distDir: '.next',
    tsconfigPath: 'tsconfig.json',
  });
});
