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

// The previous site version overwrites only the shared progress key. Keep the
// five independent flags separately so that a rollback cannot erase them.
type ProgressStorage = Pick<Storage, 'getItem' | 'setItem'>;
export type ProgressChange = {label: string; checked: boolean} | {reset: true};
export const progressStorageKey = (course: string) => 'skw-maria-progress-' + course;
export const assessmentStorageKey = (course: string) => 'skw-beginner-assessment-v1:' + course;

const assessmentFlags = (value: Record<string, unknown>): Record<string, boolean> =>
  Object.fromEntries(independentAssessmentCheckpoints.map(label => [label, value[label] === true]));

export function readCourseProgress(storage: ProgressStorage, course: string): Record<string, boolean> {
  const shared = storage.getItem(progressStorageKey(course));
  const progress = normaliseCourseProgress(shared === null ? null : JSON.parse(shared), course);
  if (!isIndependentBeginnerCourse(course)) return progress;
  const saved = storage.getItem(assessmentStorageKey(course));
  if (saved === null) {
    // Adopt any existing independent flags from the earlier combined schema.
    // An untouched legacy course does not need a new storage record yet.
    const flags = assessmentFlags(progress);
    if (independentAssessmentCheckpoints.some(label => flags[label])) {
      storage.setItem(assessmentStorageKey(course), JSON.stringify(flags));
    }
    return progress;
  }
  const parsed: unknown = JSON.parse(saved);
  // A corrupt sidecar must not be overwritten or replaced with stale mirror data.
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
      !independentAssessmentCheckpoints.every(label =>
        typeof (parsed as Record<string, unknown>)[label] === 'boolean')) {
    throw new Error('Invalid independent assessment progress record');
  }
  return {...progress, ...assessmentFlags(parsed as Record<string, unknown>)};
}

export function saveCourseProgress(storage: ProgressStorage, course: string, change: ProgressChange): Record<string, boolean> {
  // Read current persisted state, not a potentially stale component snapshot.
  const current = 'reset' in change ? {} : readCourseProgress(storage, course);
  if ('label' in change && !courseProgressSections(course).includes(change.label)) {
    throw new Error('Unknown progress checkpoint');
  }
  const next = 'reset' in change ? {} : {...current, [change.label]: change.checked === true};
  if (isIndependentBeginnerCourse(course)) {
    // Write authoritative flags before the compatibility mirror. A confirmed
    // reset writes explicit false flags so an old mirror cannot resurrect them.
    storage.setItem(assessmentStorageKey(course), JSON.stringify(assessmentFlags(next)));
  }
  storage.setItem(progressStorageKey(course), JSON.stringify(next));
  return next;
}
