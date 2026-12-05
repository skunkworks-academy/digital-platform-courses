import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import {validateIndependentPack, validateLegacyAnchors, availableMarks} from './validate-independent-assessments.mjs';

// Exercise the actual shared TypeScript without adding a test-only runtime dependency.
const source = readFileSync(new URL('../src/data/beginnerAssessmentProgress.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022}, reportDiagnostics: true});
assert.equal(compiled.diagnostics?.length ?? 0, 0);
const progress = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputText).toString('base64'));
const {beginnerCourseSlugs, courseProgressSections, normaliseCourseProgress, completedCourseSections} = progress;

test('every beginner course requires five distinct assessment checkpoints', () => {
  for (const slug of beginnerCourseSlugs) {
    const sections = courseProgressSections('beginner-' + slug);
    assert.equal(sections.length, 15);
    assert.equal(new Set(sections).size, 15);
    assert.deepEqual(sections.slice(-5), [1, 2, 3, 4, 5].map(number => 'Independent assessment ' + number));
  }
});

test('historical preparation survives, but the old final-project tick cannot complete new assessments', () => {
  for (const slug of beginnerCourseSlugs) {
    const course = 'beginner-' + slug;
    const legacy = Object.fromEntries(courseProgressSections('github').map(label => [label, true]));
    const restored = normaliseCourseProgress(legacy, course);
    assert.equal(restored['Capstone evidence'], true, 'Retain the historical marker in saved data');
    assert.equal(completedCourseSections(restored, course).length, 10);
    for (const label of progress.independentAssessmentCheckpoints) assert.equal(restored[label], false);
    const updated = {...restored, 'Independent assessment 1': true};
    assert.equal(updated['Capstone evidence'], true);
    assert.equal(completedCourseSections(updated, course).length, 11);
  }
});

test('every independent activity must be individually marked before preparation is complete', () => {
  const course = 'beginner-ai';
  const complete = Object.fromEntries(courseProgressSections(course).map(label => [label, true]));
  assert.equal(completedCourseSections(complete, course).length, 15);
  for (const label of progress.independentAssessmentCheckpoints) {
    assert.equal(completedCourseSections({...complete, [label]: false, 'Capstone evidence': true}, course).length, 14);
  }
});

test('malformed or truthy progress values cannot create completed activities', () => {
  for (const value of [null, undefined, true, 'complete', [], [true], 15]) assert.deepEqual(normaliseCourseProgress(value, 'beginner-ai'), {});
  const suspicious = {'Module 1': true, 'Module 2': 'true', 'Independent assessment 1': 1, 'Independent assessment 2': {}, 'Capstone evidence': true};
  assert.deepEqual(completedCourseSections(suspicious, 'beginner-ai'), ['Module 1']);
});

test('specialist progress retains its existing eleven-checkpoint contract', () => {
  for (const course of ['github', 'coderabbit', 'shopify', 'm365', 'automation']) {
    assert.equal(courseProgressSections(course).length, 11);
    assert.equal(courseProgressSections(course).at(-1), 'Capstone evidence');
  }
});

function fixture() {
  return availableMarks.map((marks, index) => `## Activity ${index + 1} — Independent scenario\n\n**Activity ID:** \`TEST-A${String(index + 1).padStart(2, '0')}\`\n**Available marks:** ${marks}\n**Minimum to pass:** ${Math.ceil(marks * 0.7)}\n**Outcomes assessed:** One observable skill.\n**Independent input:** A supplied fictional scenario.\n**Your task:** Review the supplied facts.\n**Evidence to submit:** A separate response.\n**Critical checks:** Keep all real credentials private.\n\n| Criterion | Marks |\n|---|---:|\n| Identify the stated facts | ${marks - 5} |\n| Verify the result | 5 |\n\n`).join('');
}

test('the assessment contract accepts five separate rubrics with correct whole-mark minima', () => {
  assert.deepEqual(validateIndependentPack(fixture(), 'TEST'), ['TEST-A01', 'TEST-A02', 'TEST-A03', 'TEST-A04', 'TEST-A05']);
});

test('the assessment contract rejects missing inputs, incorrect sums, weak minima and missing activities', () => {
  for (const broken of [
    fixture().replace('**Independent input:** A supplied fictional scenario.', ''),
    fixture().replace('| Verify the result | 5 |', '| Verify the result | 4 |'),
    fixture().replace('**Minimum to pass:** 11', '**Minimum to pass:** 10'),
    fixture().replace('TEST-A02', 'TEST-A01'),
    fixture().slice(0, fixture().indexOf('## Activity 5')),
    fixture().replace('**Critical checks:** Keep all real credentials private.', ''),
  ]) assert.throws(() => validateIndependentPack(broken, 'TEST'));
});

test('compatibility requires each original heading or exactly one explicit anchor', () => {
  const entries = [{heading: '# Old title', anchor: 'old-title'}];
  validateLegacyAnchors('# Old title\n', entries, 'sample');
  validateLegacyAnchors('<span id="old-title" />\n# Independent activities\n', entries, 'sample');
  assert.throws(() => validateLegacyAnchors('# New title', entries, 'sample'));
  assert.throws(() => validateLegacyAnchors('# Old title\n<span id="old-title" />', entries, 'sample'));
});
