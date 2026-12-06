import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {beginnerTracks} from './validate-independent-assessments.mjs';

const require = createRequire(resolve(process.env.SKW_BROWSER_QA_ROOT || '.', 'package.json'));
const {chromium} = require('playwright');
const origin = process.env.SKW_STUDIO_TEST_ORIGIN || 'http://127.0.0.1:4178';
const base = origin + '/digital-platform-courses/beginner/';
const legacyAnchors = JSON.parse(readFileSync(new URL('./fixtures/beginner-assessment-legacy-anchors.json', import.meta.url), 'utf8'));
const learning = [...Array.from({length: 6}, (_, index) => 'Module ' + (index + 1)),
  ...Array.from({length: 3}, (_, index) => 'Practical lab ' + (index + 1)), 'Knowledge check'];
const legacyProgress = Object.fromEntries([...learning, 'Capstone evidence'].map(label => [label, true]));
const notes = 'Historical fictional evidence retained for reviewer discussion.';
const progressKey = slug => 'skw-maria-progress-beginner-' + slug;
const workbookKey = slug => 'skw-beginner-workbook-v1:beginner/' + slug + '/assessment/capstone';
const pageErrors = [];
let migrationCases = 0;

async function isolate(context) {
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  context.on('page', page => page.on('pageerror', error => pageErrors.push(error.message)));
}

async function visit(page, path) {
  const response = await page.goto(base + path + '/', {waitUntil: 'domcontentloaded'});
  assert.ok(response?.ok(), 'Failed local route: ' + path);
}

async function completion(page, slug, count, ready) {
  await visit(page, slug + '/assessment/completion');
  const panel = page.locator('#course-completion');
  await panel.getByText(count + '/15', {exact: true}).waitFor();
  assert.equal(await panel.getByText(ready ? 'Ready for review' : 'Not yet ready', {exact: true}).count(), 1);
  const award = panel.locator('.academyCompletionAward');
  assert.match(await award.innerText(), /authorised Academy review|authorised Academy reviewer/);
  assert.equal(await award.getByRole('button', {name: /issue|download/i}).count(), 0, 'Browser progress cannot issue an award');
  assert.equal(await award.locator('[download]').count(), 0, 'No local award download may bypass review');
  assert.equal(await award.getByRole('link', {name: /issue|download/i}).count(), 0, 'No award-issuance link may bypass review');
}

const browser = await chromium.launch({headless: true});
try {
  for (const viewport of [{width: 1280, height: 900}, {width: 390, height: 844}]) {
    const context = await browser.newContext({viewport});
    await isolate(context);
    await context.addInitScript(({origin, tracks, legacyProgress, notes}) => {
      if (location.origin !== origin) return;
      if (sessionStorage.getItem('assessment-test-seeded')) return;
      for (const [slug] of tracks) {
        localStorage.setItem('skw-maria-progress-beginner-' + slug, JSON.stringify(legacyProgress));
        localStorage.setItem('skw-beginner-knowledge-v1:beginner-' + slug,
          JSON.stringify({correct: 10, total: 12, passed: true, recordedAt: '2026-12-03T00:00:00Z'}));
        localStorage.setItem('skw-beginner-workbook-v1:beginner/' + slug + '/assessment/capstone',
          JSON.stringify({marks: [true, false, true], notes: notes + ' (' + slug + ')'}));
      }
      sessionStorage.setItem('assessment-test-seeded', 'true');
    }, {origin, tracks: beginnerTracks, legacyProgress, notes});
    const page = await context.newPage();
    for (const [slug] of beginnerTracks) {
      const expectedNotes = notes + ' (' + slug + ')';
      await visit(page, slug + '/assessment/capstone');
      const article = page.locator('article');
      assert.equal(await article.getByRole('heading', {level: 2, name: /^Activity [1-5] — /}).count(), 5);
      assert.ok(!/\bcapstones?\b/i.test(await article.innerText()), 'Retired requirement remains visible for ' + slug);
      for (const {anchor} of legacyAnchors.documents['docs/beginner/' + slug + '/assessment/capstone.mdx']) {
        assert.equal(await page.locator('[id="' + anchor + '"]').count(), 1, 'Legacy fragment missing or duplicated: ' + anchor);
      }
      const workbook = page.locator('#page-workbook');
      await page.waitForFunction(expected => document.querySelector('#page-workbook textarea')?.value === expected, expectedNotes);
      assert.equal(await workbook.getByRole('checkbox').nth(0).isChecked(), true);
      assert.equal(await workbook.getByRole('checkbox').nth(1).isChecked(), false);
      assert.equal(await workbook.getByRole('checkbox').nth(2).isChecked(), true);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 2, slug + ': document overflows viewport by ' + overflow + 'px');

      await visit(page, slug);
      const tracker = page.getByRole('region', {name: 'Self-paced course progress'});
      await tracker.getByText(/10 of 15 checkpoints/).waitFor();
      assert.equal(await tracker.getByRole('checkbox').count(), 15);
      for (const label of learning) assert.equal(await tracker.getByLabel(label, {exact: true}).isChecked(), true);
      for (let number = 1; number <= 5; number++) {
        assert.equal(await tracker.getByLabel('Independent assessment ' + number, {exact: true}).isChecked(), false);
      }
      await completion(page, slug, 10, false);
      await visit(page, slug);
      await tracker.getByText(/10 of 15 checkpoints/).waitFor();
      for (let number = 1; number <= 5; number++) await tracker.getByLabel('Independent assessment ' + number, {exact: true}).check();
      await tracker.getByText(/15 of 15 checkpoints/).waitFor();
      const persisted = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), progressKey(slug));
      assert.equal(persisted['Capstone evidence'], true, 'Historical marker must remain available');
      await completion(page, slug, 15, true);
      // Simulate the previous compiled application's overwrite of its 11 known labels.
      await page.evaluate(({key, labels}) => {
        const old = JSON.parse(localStorage.getItem(key));
        const next = Object.fromEntries(labels.map(label => [label, old[label] === true]));
        next['Module 1'] = false;
        localStorage.setItem(key, JSON.stringify(next));
      }, {key: progressKey(slug), labels: Object.keys(legacyProgress)});
      await completion(page, slug, 14, false);
      await visit(page, slug);
      await tracker.getByText(/14 of 15 checkpoints/).waitFor();
      for (let number = 1; number <= 5; number++) {
        assert.equal(await tracker.getByLabel('Independent assessment ' + number, {exact: true}).isChecked(), true);
      }
      await tracker.getByLabel('Module 1', {exact: true}).check();
      await completion(page, slug, 15, true);
      await visit(page, slug);
      await tracker.getByText(/15 of 15 checkpoints/).waitFor();
      await tracker.getByLabel('Independent assessment 5', {exact: true}).uncheck();
      await completion(page, slug, 14, false);
      assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).notes, workbookKey(slug)), expectedNotes);
      migrationCases++;
    }
    // A complete checklist must still require the recorded numeric quiz threshold.
    await visit(page, 'ai');
    const aiTracker = page.getByRole('region', {name: 'Self-paced course progress'});
    await aiTracker.getByText(/14 of 15 checkpoints/).waitFor();
    await aiTracker.getByLabel('Independent assessment 5', {exact: true}).check();
    await aiTracker.getByText(/15 of 15 checkpoints/).waitFor();
    await page.evaluate(() => {
      localStorage.setItem('skw-beginner-knowledge-v1:beginner-ai', JSON.stringify({correct: 9, total: 12, passed: true}));
    });
    await completion(page, 'ai', 15, false);
    await page.locator('#course-completion').getByText('9/12', {exact: true}).waitFor();
    await page.evaluate(() => localStorage.removeItem('skw-beginner-knowledge-v1:beginner-ai'));
    await completion(page, 'ai', 15, false);
    await page.locator('#course-completion').getByText('Not recorded', {exact: true}).waitFor();
    // The duplicate historical route must point to the one authoritative pack.
    await visit(page, 'productivity/assessment/capstone');
    const canonical = page.locator('article').getByRole('link', {name: 'five independent Microsoft 365 and Excel activities'});
    assert.match(await canonical.getAttribute('href'), /\/beginner\/microsoft-productivity\/assessment\/capstone\/?$/);
    await context.close();
  }

  // Storage denial must preserve usable study controls without inventing readiness.
  const blocked = await browser.newContext();
  await isolate(blocked);
  await blocked.addInitScript(() => {
    for (const method of ['getItem', 'setItem', 'removeItem']) {
      Object.defineProperty(Storage.prototype, method, {value() {throw new DOMException('Blocked by test', 'SecurityError');}});
    }
  });
  const blockedPage = await blocked.newPage();
  await visit(blockedPage, 'ai');
  const blockedTracker = blockedPage.getByRole('region', {name: 'Self-paced course progress'});
  await blockedTracker.getByText('Browser storage is unavailable; this tracker may reset after refresh.').waitFor();
  await blockedTracker.getByLabel('Independent assessment 1', {exact: true}).check();
  await blockedTracker.getByText('Browser storage could not be fully updated; some progress may not be saved.').waitFor();
  await completion(blockedPage, 'ai', 0, false);
  await blockedPage.getByText('Browser progress storage could not be read. You can still return to the lessons.').waitFor();
  await blocked.close();
  assert.deepEqual(pageErrors, [], 'Browser runtime errors');
} finally {
  await browser.close();
}
console.log('Independent assessment browser acceptance passed: ' + migrationCases + ' course/viewport migration and rollback-write recovery cases, 4 quiz-gate checks, 2 legacy-route checks and 1 blocked-storage case.');
