import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export const beginnerTracks = [
  ['ai', 'SKW-BEG-AI-101'], ['cyber', 'SKW-BEG-CYB-101'],
  ['it-support', 'SKW-BEG-IT-101'], ['microsoft-productivity', 'SKW-BEG-M365-101'],
  ['cloud', 'SKW-BEG-CLD-101'],
];
export const availableMarks = [15, 25, 25, 20, 15];
const field = (block, label) => {
  const match = block.match(new RegExp('^\\*\\*' + label + ':\\*\\*[ \\t]*(.+)$', 'm'));
  assert.ok(match?.[1]?.trim(), 'Missing independent activity field: ' + label);
  return match[1].trim();
};

export function validateIndependentPack(source, courseId) {
  const headings = [...source.matchAll(/^## (.+)$/gm)];
  const activities = headings.filter(heading => /^Activity \d+ — /.test(heading[1]));
  assert.equal(activities.length, 5, courseId + ': five separately specified activities required');
  const ids = new Set();
  for (let index = 0; index < activities.length; index++) {
    const heading = activities[index];
    assert.ok(heading[1].startsWith('Activity ' + (index + 1) + ' — '), 'Activity numbering/order is invalid');
    const following = headings.find(item => item.index > heading.index);
    const block = source.slice(heading.index, following?.index ?? source.length);
    const id = field(block, 'Activity ID').replace(/^`|`$/g, '');
    assert.equal(id, courseId + '-A' + String(index + 1).padStart(2, '0'), 'Activity ID is not stable/course-scoped');
    assert.ok(!ids.has(id), 'Duplicate activity ID');
    ids.add(id);
    const marksText = field(block, 'Available marks');
    const minimumText = field(block, 'Minimum to pass');
    assert.match(marksText, /^\d+$/, 'Available marks must be a whole number');
    assert.match(minimumText, /^\d+$/, 'Minimum mark must be a whole number');
    const marks = Number(marksText);
    assert.equal(marks, availableMarks[index], id + ': changed available marks');
    assert.equal(Number(minimumText), Math.ceil(marks * 0.7), id + ': independent 70% threshold is incorrect');
    for (const label of ['Outcomes assessed', 'Independent input', 'Your task', 'Evidence to submit', 'Critical checks']) {
      field(block, label);
    }
    const tables = [...block.matchAll(/^\|[ \t]*Criterion[ \t]*\|[ \t]*Marks[ \t]*\|[ \t]*\r?\n((?:\|[^\n]*\|[ \t]*(?:\r?\n|$))+)/gm)];
    assert.equal(tables.length, 1, id + ': exactly one analytic marking table required');
    const rows = tables[0][1].trim().split(/\r?\n/).filter(line => !/^\|[ \t:|-]+\|$/.test(line));
    assert.ok(rows.length >= 2, id + ': observable analytic criteria required');
    let total = 0;
    for (const row of rows) {
      const columns = row.split('|').slice(1, -1).map(value => value.trim());
      assert.equal(columns.length, 2, id + ': malformed criterion row');
      assert.ok(columns[0].length > 0, id + ': missing criterion');
      assert.match(columns[1], /^[1-9]\d*$/, id + ': criterion marks must be positive whole numbers');
      total += Number(columns[1]);
    }
    assert.equal(total, marks, id + ': analytic marks do not sum to the activity maximum');
  }
  return [...ids];
}

export function validateLegacyAnchors(source, entries, name) {
  for (const {heading, anchor} of entries) {
    const unchanged = source.split(/\r?\n/).filter(line => line === heading).length;
    const aliases = [...source.matchAll(/<span\s+id="([^"]+)"\s*\/>/g)].filter(match => match[1] === anchor).length;
    assert.equal(unchanged + aliases, 1, name + ': preserve exactly one legacy anchor ' + anchor);
  }
}

export function learnerText(source) {
  return source.replace(/<span\s+id="[^"]+"\s*\/>/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\b(?:href|to)="[^"]*"/g, '');
}

export function validateAssessmentCollection(root = process.cwd()) {
  const read = path => readFileSync(resolve(root, path), 'utf8');
  const compatibility = JSON.parse(read('scripts/fixtures/beginner-assessment-legacy-anchors.json'));
  for (const [path, entries] of Object.entries(compatibility.documents)) validateLegacyAnchors(read(path), entries, path);
  const allIds = [];
  for (const [slug, courseId] of beginnerTracks) {
    const base = 'docs/beginner/' + slug + '/';
    allIds.push(...validateIndependentPack(read(base + 'assessment/capstone.mdx'), courseId));
    for (const file of ['index.mdx', 'course-guide.mdx', 'assessment/capstone.mdx', 'assessment/rubric.mdx', 'assessment/knowledge-check.mdx', 'assessment/completion.mdx']) {
      assert.ok(!/\bcapstones?\b/i.test(learnerText(read(base + file))), 'Retired assessment requirement remains visible: ' + base + file);
    }
  }
  assert.equal(new Set(allIds).size, 25, 'Activity identities must be unique across all five packs');
  return {packs: beginnerTracks.length, activities: allIds.length, legacyAnchors: Object.values(compatibility.documents).flat().length};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = validateAssessmentCollection();
  console.log('Independent assessment contract passed: ' + result.packs + ' packs, ' + result.activities + ' activities and ' + result.legacyAnchors + ' retained heading anchors.');
}
