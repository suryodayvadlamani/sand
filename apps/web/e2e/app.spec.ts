import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { onboard, signUp } from './sign-in';

const ANSWER =
  'I led our billing migration, split it into four steps, and cut failed payments by 32 percent in two months.';

async function expectAccessible(page: Page): Promise<void> {
  // The title is swapped for a moment while the app moves between pages.
  await expect(page).toHaveTitle(/./);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      violations.map(({ id, nodes }) => ({
        id,
        colorScheme,
        targets: nodes.map((node) => node.target),
      })),
    ).toEqual([]);
  }
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Collects script errors and blocked resources, which would reveal a broken security policy. */
function watchForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (/Content Security Policy|hydrat/i.test(message.text())) errors.push(message.text());
  });
  return errors;
}

test.describe('public pages', () => {
  for (const path of [
    '/',
    '/pricing',
    '/blog',
    '/blog/when-you-do-not-have-numbers',
    '/privacy',
    '/sign-in',
  ]) {
    test(`${path} is accessible and runs under the security policy`, async ({ page }) => {
      const errors = watchForErrors(page);
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectAccessible(page);
      expect(errors).toEqual([]);
    });
  }

  test('search engines get titles, canonical links and a sitemap', async ({ page, request }) => {
    await page.goto('/blog/when-you-do-not-have-numbers');
    await expect(page).toHaveTitle(/numbers.*\| Sanvad/);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
      'href',
      /\/blog\/when-you-do-not-have-numbers$/,
    );
    expect(
      JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? ''),
    ).toMatchObject({ '@type': 'BlogPosting' });
    expect(await (await request.get('/sitemap.xml')).text()).toContain(
      '/blog/when-you-do-not-have-numbers',
    );
    expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /practice');
    expect((await request.get('/blog/unknown')).status()).toBe(404);
  });
});

test('signed-out visitors are sent to sign in', async ({ page }) => {
  await page.goto('/practice');
  await expect(page).toHaveURL(/sign-in/);
});

test('a new person can practise, retry, review and delete their account', async ({ page }) => {
  test.slow();
  const errors = watchForErrors(page);
  const email = await signUp(page);
  await expectAccessible(page);
  await onboard(page);
  await expect(page.getByText('10 credits')).toBeVisible();

  await page.getByRole('button', { name: 'Hint' }).click();
  await expect(page.getByRole('status').first()).toBeVisible();
  const submit = page.getByRole('button', { name: 'Get feedback' });
  await page.getByLabel('Your answer').fill('Too short');
  await expect(submit).toBeDisabled();
  await page.getByLabel('Your answer').fill(ANSWER);
  // The draft is kept on the device.
  await page.reload();
  await expect(page.getByLabel('Your answer')).toHaveValue(ANSWER);

  await submit.click();
  await expect(page.getByText('This is simulated feedback')).toBeVisible();
  await expect(page.getByRole('meter')).toHaveCount(5);
  await expect(page.getByText('9 credits')).toBeVisible();
  await expectAccessible(page);

  const question = await page.getByRole('heading', { level: 1 }).textContent();
  await page.getByRole('button', { name: 'Try this question again' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(question ?? '');
  await expect(page.getByLabel('Your answer')).toHaveValue('');

  await page.getByRole('link', { name: 'Past answers' }).click();
  await page.getByRole('link', { name: new RegExp(question?.slice(0, 30) ?? '') }).click();
  await expect(page.getByText(ANSWER)).toBeVisible();

  await page.getByRole('link', { name: '9 credits' }).click();
  await expect(page.getByText('Enough for 9 more answers')).toBeVisible();
  await expect(page.getByRole('row', { name: /Answer sent for feedback.*-1 9/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Welcome credits.*\+10 10/ })).toBeVisible();
  await page.getByRole('button', { name: 'Add 10 test credits' }).click();
  await expect(page.getByRole('row', { name: /Test credits.*\+10 19/ })).toBeVisible();
  await expect(page.getByRole('link', { name: '19 credits' })).toBeVisible();
  await page.getByText('Technical details: AI tokens and cost').click();
  await expect(page.getByText('Feedback requests')).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByLabel(/to confirm/)).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel(/to confirm/).fill(email);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/practice');
  await expect(page).toHaveURL(/sign-in/);
  expect(errors).toEqual([]);
});

test('an answer written offline is sent when the connection returns', async ({ page, context }) => {
  await signUp(page);
  await onboard(page);
  await page.getByLabel('Your answer').fill(ANSWER);
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Get feedback' }).click();
  await expect(page.getByText('You are offline')).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('meter')).toHaveCount(5);
  await expect(page.getByText('9 credits')).toBeVisible();
});

test('a mock interview follows up, scores the answers and reports', async ({ page }) => {
  test.slow();
  const errors = watchForErrors(page);
  await signUp(page);
  await onboard(page);
  await page.getByRole('link', { name: 'Interviews' }).click();
  await page.getByRole('link', { name: 'Add a role' }).click();
  await page.getByLabel('Role title').fill('Senior product manager');
  await page.getByRole('button', { name: 'Create my plan' }).click();
  await page.getByRole('link', { name: 'Mock interview' }).click();
  await expect(page.getByRole('button', { name: 'Start interview' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Start interview' }).click();

  await expect(page.getByRole('heading', { name: 'Question 1 of 5' })).toBeVisible();
  await expect(page.getByText('5 credits')).toBeVisible();
  const answer = page.getByLabel('Your answer');
  const send = page.getByRole('button', { name: 'Send answer' });
  await answer.fill('I led the move to a new billing system.');
  await send.click();
  await expect(page.getByText('What was the result, in numbers?')).toBeVisible();
  await expect(answer).toHaveValue('');
  await expectAccessible(page);
  // The conversation is kept on the server, so leaving loses nothing.
  await page.reload();
  await expect(page.getByText('What was the result, in numbers?')).toBeVisible();
  await answer.fill('Failed payments fell by 32 percent.');
  await send.click();
  await expect(page.getByRole('heading', { name: 'Question 2 of 5' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip question' }).click();
  await expect(page.getByRole('heading', { name: 'Question 3 of 5' })).toBeVisible();
  await page.getByRole('button', { name: 'End interview' }).click();
  await page.getByRole('button', { name: 'End and get report' }).click();

  await expect(page.getByText('This is a simulated report')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('You ended after 2 of 5 questions')).toBeVisible();
  await expect(page.getByText('9 credits')).toBeVisible();
  await expect(page.getByText('Failed payments fell by 32 percent.')).toBeVisible();
  await expect(page.getByText('Skipped', { exact: true })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Delete interview' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page).toHaveURL(/interviews$/);
  await expect(page.getByText('Past interviews')).toBeHidden();
  expect(errors).toEqual([]);
});

test('coached practice gives hints and feedback, and a retest clears a topic', async ({ page }) => {
  test.slow();
  const errors = watchForErrors(page);
  await signUp(page);
  await onboard(page);
  await page.goto('/roles/new');
  await page.getByLabel('Role title').fill('Senior product manager');
  await page.getByRole('button', { name: 'Create my plan' }).click();
  await page.getByRole('link', { name: 'Coached practice' }).click();
  await expect(page.getByRole('button', { name: 'Start practice' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Start practice' }).click();

  await expect(page.getByText('Question 1 of 4')).toBeVisible();
  await page.getByRole('button', { name: 'Hint' }).click();
  await expect(page.getByText('Simulated hint')).toBeVisible();
  const answer = page.getByRole('textbox', { name: /^Your answer/ });
  const send = page.getByRole('button', { name: 'Get feedback' });
  await answer.fill('I led the move to a new billing system.');
  await send.click();
  await expect(page.getByText('25 / 100')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Try this question again' }).click();
  await expect(answer).toHaveValue('');
  await answer.fill('Failed payments fell by 32 percent.');
  await send.click();
  await expect(page.getByText('Your try before this scored 25.')).toBeVisible();
  // Everything is kept on the server, so leaving loses nothing.
  await page.reload();
  await expect(answer).toHaveValue('Failed payments fell by 32 percent.');
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(page.getByText('Question 2 of 4')).toBeVisible();
  await page.getByRole('button', { name: 'End practice' }).click();
  await expect(page.getByText('Your first tries averaged 25.')).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('link', { name: 'Practise more' }).click();
  await page.getByLabel('Retest one topic').selectOption('behavioural_stories');
  await page.getByRole('button', { name: 'Start retest' }).click();
  for (const number of [1, 2, 3]) {
    await expect(page.getByText(`Question ${number} of 3`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hint' })).toBeHidden();
    await answer.fill('Failed payments fell by 32 percent.');
    await send.click();
    await page.getByRole('button', { name: number === 3 ? 'Finish' : 'Next question' }).click();
  }
  await expect(page.getByText('You passed.')).toBeVisible();
  await expect(page.getByText('5 credits')).toBeVisible();
  await expectAccessible(page);

  await page.goto('/journey');
  await expect(page.getByRole('link', { name: 'See feedback' }).first()).toBeVisible();
  await page.goto('/coaching');
  await expect(page.getByText('Passed', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the dashboard leads to a baseline, then shows progress and the journey', async ({ page }) => {
  test.slow();
  const errors = watchForErrors(page);
  await signUp(page);
  await onboard(page);
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(
    page.getByRole('heading', { name: 'Add the role you are aiming for' }),
  ).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Add a role' }).click();
  await page.getByLabel('Role title').fill('Senior product manager');
  await page.getByRole('button', { name: 'Create my plan' }).click();
  await expect(page.getByText('0 of 12 done')).toBeVisible();

  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.getByText('No baseline yet')).toBeVisible();
  const firstTask = page.getByRole('checkbox').first();
  const taskText = await page
    .locator('label', { has: page.getByRole('checkbox') })
    .first()
    .innerText();
  await firstTask.click();
  await expect(page.getByRole('checkbox', { name: taskText })).toBeHidden();
  await page.getByRole('link', { name: 'Start baseline' }).click();
  await page.getByRole('button', { name: 'Start interview' }).click();
  await page.getByLabel('Your answer').fill('I cut failed payments a lot.');
  await page.getByRole('button', { name: 'Send answer' }).click();
  await expect(page.getByText('What was the result, in numbers?')).toBeVisible();
  await page.getByRole('button', { name: 'Skip question' }).click();
  for (const number of [2, 3, 4, 5]) {
    await expect(page.getByRole('heading', { name: `Question ${number} of 5` })).toBeVisible();
    await page.getByRole('button', { name: 'Skip question' }).click();
  }
  // The score arrives while the dashboard is open, without reloading it.
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.getByText('Readiness')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('These scores include simulated reports')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Recent interviews' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Retest it' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Retest Behavioural stories' }).click();
  await expect(page.getByLabel('Retest one topic')).toHaveValue('behavioural_stories');
  await expect(page.getByRole('button', { name: 'Start retest' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Progress', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Overall score' })).toBeVisible();
  await expect(page.getByRole('link', { name: /your baseline\. Open report/ })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Journey' }).click();
  await expect(page.getByText(/^Baseline set at/)).toBeVisible();
  await expect(page.getByText('Finished a plan task')).toBeVisible();
  await expect(page.getByText('Joined Sanvad')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Open report' }).click();
  await expect(page.getByText('This is your baseline for this role')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Retest Behavioural stories' })).toBeVisible();
  await expectAccessible(page);
  expect(errors).toEqual([]);
});

test('a resume fills the profile, and a job description becomes a prep plan', async ({ page }) => {
  test.slow();
  const errors = watchForErrors(page);
  await signUp(page);
  // A real PDF, so the reader and its worker run under the security policy.
  const printer = await page.context().newPage();
  await printer.setContent(
    '<h1>Asha Verma</h1><p>Product manager with 8 years of experience in payments.</p><p>Skills: Roadmapping, user research and SQL.</p>',
  );
  const pdf = await printer.pdf();
  await printer.close();

  const upload = page.getByRole('button', { name: 'Upload resume' });
  await expect(upload).toBeDisabled();
  await page.getByRole('checkbox').check();
  await page
    .getByLabel('Resume file')
    .setInputFiles({ name: 'Asha resume.pdf', mimeType: 'application/pdf', buffer: pdf });
  await expect(page.getByText('This is a simulated reading')).toBeVisible();
  await expect(page.getByLabel('Years of experience')).toHaveValue('8');
  await expect(page.getByLabel(/^Skills/)).toHaveValue('SQL, Roadmapping, User research');
  await expectAccessible(page);
  await page.getByLabel('Role you are preparing for').fill('Senior product manager');
  await page.getByRole('button', { name: 'Save and continue' }).click();

  await expect(page).toHaveURL(/roles\/new/);
  await expectAccessible(page);
  await page.getByLabel('Role title').fill('Senior product manager');
  await page.getByLabel('Job description').fill('Own the roadmap for our payments product.');
  await page.getByRole('button', { name: 'Create my plan' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Senior product manager');
  await expect(page.getByText('0 of 12 done')).toBeVisible();
  await expect(page.getByRole('meter')).toHaveAttribute('aria-valuenow', '50');
  await page.getByRole('checkbox').first().click();
  await expect(page.getByRole('checkbox').first()).toBeChecked();
  await expect(page.getByText('1 of 12 done')).toBeVisible();
  await expectAccessible(page);
  await page.reload();
  await expect(page.getByText('1 of 12 done')).toBeVisible();

  await page.getByRole('button', { name: 'Tailor my resume' }).click();
  const version = page.getByRole('article', { name: /^Version from/ });
  await expect(version.getByText('This is a simulated version')).toBeVisible();
  await expect(version.getByText('Based on Asha resume')).toBeVisible();
  await expect(version.getByText('Asked for, but not in your resume')).toBeVisible();
  await expectAccessible(page);
  const downloading = page.waitForEvent('download');
  await version.getByRole('button', { name: 'Download as text' }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe('Resume for Senior product manager.txt');
  expect(await readFile(await file.path(), 'utf8')).toContain('Product manager with 8 years');

  await page.getByRole('link', { name: 'Resumes' }).click();
  await expect(page.getByRole('heading', { name: 'Asha resume' })).toBeVisible();
  await page.getByRole('button', { name: 'View text' }).click();
  await expect(page.getByText('Product manager with 8 years')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tailored to a role' })).toBeVisible();
  await version.getByRole('button', { name: 'View' }).click();
  await expect(version.getByRole('button', { name: 'Copy text' })).toBeVisible();
  await expectAccessible(page);
  expect(errors).toEqual([]);
});
