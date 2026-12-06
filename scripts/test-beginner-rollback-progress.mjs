import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/data/beginnerAssessmentProgress.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert.equal(compiled.diagnostics?.length ?? 0, 0);
const {beginnerCourseSlugs,courseProgressSections,completedCourseSections,independentAssessmentCheckpoints: flags,legacyPracticalCheckpoint,progressStorageKey,assessmentStorageKey,readCourseProgress,saveCourseProgress} = await import('data:text/javascript;base64,'+Buffer.from(compiled.outputText).toString('base64'));

const course = 'beginner-ai';
const memory = () => {
  const map = new Map();
  return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
};
const legacyLabels = courseProgressSections('github');
const legacyFull = Object.fromEntries(legacyLabels.map(label=>[label,true]));
const read = (storage,c=course)=>readCourseProgress(storage,c);
const save = (storage,label,checked=true,c=course)=>saveCourseProgress(storage,c,{label,checked});
const put = (storage,c,value)=>storage.setItem(progressStorageKey(c),JSON.stringify(value));
const setFlags = (storage,c=course)=>flags.forEach(label=>save(storage,label,true,c));

// Model the verified old CourseProgress writer: read only the 11 known labels,
// then overwrite the same storage record when a checkbox is changed.
function legacyEdit(storage,c,label,checked) {
  const old = JSON.parse(storage.getItem(progressStorageKey(c))??'{}');
  const next = Object.fromEntries(legacyLabels.map(k=>[k,old[k]===true]));
  put(storage,c,{...next,[label]:checked});
}

for (const slug of beginnerCourseSlugs) {
  test(`${slug}: forward → rollback write → recovery preserves independent preparation`,()=>{
    const s=memory(), c='beginner-'+slug;
    put(s,c,legacyFull);
    assert.equal(completedCourseSections(read(s,c),c).length,10);
    setFlags(s,c);
    assert.equal(completedCourseSections(read(s,c),c).length,15);
    legacyEdit(s,c,'Module 1',false);
    assert.ok(flags.every(f=>!(f in JSON.parse(s.getItem(progressStorageKey(c))))));
    const recovered=read(s,c);
    assert.ok(flags.every(f=>recovered[f]===true));
    assert.equal(recovered['Module 1'],false);
    assert.equal(recovered[legacyPracticalCheckpoint],true);
    assert.equal(completedCourseSections(recovered,c).length,14);
  });
}

test('legacy-only completion creates no independent pass or sidecar',()=>{
  const s=memory();put(s,course,legacyFull);
  assert.equal(completedCourseSections(read(s),course).length,10);
  assert.equal(s.getItem(assessmentStorageKey(course)),null);
});
test('combined-schema flags are migrated on read before a legacy overwrite',()=>{
  const s=memory();put(s,course,{...legacyFull,[flags[0]]:true,[flags[1]]:'true'});
  read(s);legacyEdit(s,course,'Module 2',false);
  assert.equal(read(s)[flags[0]],true);assert.equal(read(s)[flags[1]],false);
});
test('explicit false sidecar wins over a stale true mirror',()=>{
  const s=memory();save(s,flags[0]);save(s,flags[0],false);
  put(s,course,{...legacyFull,[flags[0]]:true});
  assert.equal(read(s)[flags[0]],false);
});
test('confirmed new-version reset clears both records without resurrection',()=>{
  const s=memory();put(s,course,legacyFull);setFlags(s);
  saveCourseProgress(s,course,{reset:true});
  put(s,course,{[flags[0]]:true});
  assert.equal(completedCourseSections(read(s),course).length,0);
  assert.ok(flags.every(f=>JSON.parse(s.getItem(assessmentStorageKey(course)))[f]===false));
});
test('legacy reset affects shared checkpoints but cannot delete separate assessment flags',()=>{
  const s=memory();put(s,course,legacyFull);setFlags(s);put(s,course,{});
  assert.equal(completedCourseSections(read(s),course).length,5);
});
test('course isolation and specialist contract are preserved',()=>{
  const s=memory();save(s,flags[0]);save(s,'Module 1',true,'github');
  assert.notEqual(read(s,'beginner-cloud')[flags[0]],true);
  assert.equal(s.getItem(assessmentStorageKey('github')),null);
  assert.equal(courseProgressSections('github').length,11);
  assert.throws(()=>save(s,flags[0],true,'github'));
});
test('corrupt sidecar fails closed and is never overwritten by a stale mirror',()=>{
  for(const bad of ['{','null','[]','{}',JSON.stringify(Object.fromEntries(flags.map(f=>[f,'true'])))]){
    const s=memory();put(s,course,{...legacyFull,[flags[0]]:true});s.setItem(assessmentStorageKey(course),bad);
    assert.throws(()=>read(s));assert.throws(()=>save(s,'Module 1'));
    assert.equal(s.getItem(assessmentStorageKey(course)),bad);
  }
});
test('sequential edits read current state rather than replace with stale snapshots',()=>{
  const s=memory();read(s);save(s,flags[0]);save(s,flags[1]);save(s,'Module 3');
  assert.ok(read(s)[flags[0]]&&read(s)[flags[1]]&&read(s)['Module 3']);
});
test('blocked reads or sidecar writes fail without changing shared progress',()=>{
  const s=memory();put(s,course,legacyFull);const before=s.getItem(progressStorageKey(course));
  assert.throws(()=>save({getItem(){throw Error('blocked')},setItem:s.setItem},flags[0]));
  assert.throws(()=>save({getItem:s.getItem,setItem(k,v){if(k===assessmentStorageKey(course))throw Error('quota');s.setItem(k,v)}},flags[0]));
  assert.equal(s.getItem(progressStorageKey(course)),before);
});
test('partial mirror failure is reported, but the written independent flag remains recoverable',()=>{
  const s=memory();put(s,course,legacyFull);
  assert.throws(()=>save({getItem:s.getItem,setItem(k,v){if(k===progressStorageKey(course))throw Error('quota');s.setItem(k,v)}},flags[0]));
  assert.equal(read(s)[flags[0]],true);
});

test('explicit confirmed reset can repair a corrupt sidecar without restoring stale marks',()=>{
  const s=memory();put(s,course,{...legacyFull,[flags[0]]:true});s.setItem(assessmentStorageKey(course),'broken');
  saveCourseProgress(s,course,{reset:true});assert.equal(completedCourseSections(read(s),course).length,0);
});
