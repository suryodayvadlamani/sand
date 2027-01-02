import { expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const API_LOG = new URL('../.local/api-e2e.log', import.meta.url);

const codesSoFar = async (): Promise<string[]> =>
  [...(await readFile(API_LOG, 'utf8')).matchAll(/Sign-in code \(local only\): (\d{6})/g)].map(
    ([, code = '']) => code,
  );

/** Signs up a new person, reading the code the API prints outside production. */
export async function signUp(page: Page): Promise<string> {
  const email = `browser-${randomUUID()}@example.com`;
  const before = (await codesSoFar()).length;
  await page.goto('/sign-in');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect.poll(async () => (await codesSoFar()).length).toBeGreaterThan(before);
  await page.getByLabel('Six-digit code').fill((await codesSoFar()).at(-1) ?? '');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/onboarding/);
  return email;
}

export async function onboard(page: Page): Promise<void> {
  await page.getByLabel('Role you are preparing for').fill('Backend engineer');
  await page.getByLabel('Years of experience').fill('4');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page).toHaveURL(/roles\/new/);
  await page.getByRole('link', { name: 'Skip for now' }).click();
  await expect(page).toHaveURL(/practice/);
}
