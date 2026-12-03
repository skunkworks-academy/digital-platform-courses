/** Browser preparation only: these checkpoints never establish a verified award. */
export const beginnerCourseSlugs = ['ai', 'cyber', 'it-support', 'microsoft-productivity', 'cloud'] as const;
export const independentAssessmentCheckpoints = Array.from({length: 5}, (_, index) => 'Independent assessment ' + (index + 1));
export const legacyPracticalCheckpoint = 'Capstone evidence';
const learningCheckpoints = [
  ...Array.from({length: 6}, (_, index) => 'Module ' + (index + 1)),
  ...Array.from({length: 3}, (_, index) => 'Practical lab ' + (index + 1)),
  'Knowledge check',
];

export function isIndependentBeginnerCourse(course: string): boolean {
  return beginnerCourseSlugs.some(slug => course === 'beginner-' + slug);
}

export function courseProgressSections(course: string): string[] {
  return [...learningCheckpoints, ...(isIndependentBeginnerCourse(course)
    ? independentAssessmentCheckpoints
    : [legacyPracticalCheckpoint])];
}

export function normaliseCourseProgress(value: unknown, course: string): Record<string, boolean> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  // Retain the historical marker when saving, but never count it as evidence
  // for any newly introduced independent beginner activity.
  // Array.from also preserves Set iteration under this site's loose Babel
  // spread transform; spreading a Set becomes a single array item there.
  const retained = Array.from(new Set([...courseProgressSections(course), legacyPracticalCheckpoint]));
  return Object.fromEntries(retained.map(label => [label, record[label] === true]));
}

export function completedCourseSections(value: unknown, course: string): string[] {
  const progress = normaliseCourseProgress(value, course);
  return courseProgressSections(course).filter(label => progress[label]);
}
