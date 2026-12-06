import React,{useEffect,useState} from 'react';
import {courseProgressSections,readCourseProgress,saveCourseProgress,type ProgressChange} from '@site/src/data/beginnerAssessmentProgress';
type Props={course:string};
export default function CourseProgress({course}:Props){
 const sections=courseProgressSections(course);
 const [checked,setChecked]=useState<Record<string,boolean>>({});
 const [ready,setReady]=useState(false);
 const [confirmReset,setConfirmReset]=useState(false);
 const [status,setStatus]=useState('');
 useEffect(()=>{
  setChecked({});setReady(false);setConfirmReset(false);setStatus('');
  try{setChecked(readCourseProgress(localStorage,course));}catch{setStatus('Browser storage is unavailable; this tracker may reset after refresh.')}
  setReady(true);
 },[course]);
 const completed=sections.filter(s=>checked[s]===true).length,percent=Math.round(completed/sections.length*100);
 function persist(change:ProgressChange){
  setConfirmReset(false);
  try{
   setChecked(saveCourseProgress(localStorage,course,change));
   setStatus('reset' in change?'Local progress tracker cleared.':'Progress saved in this browser.');
  }catch{
   setChecked(previous=>'reset' in change?{}:{...previous,[change.label]:change.checked});
   setStatus('Browser storage could not be fully updated; some progress may not be saved.');
  }
 }
 function reset(){
  if(!confirmReset){setConfirmReset(true);setStatus('Select Confirm reset to clear your local progress.');return;}
  persist({reset:true});
 }
 return <section className="courseProgress" aria-label="Self-paced course progress">
  <h2>Learning progress checklist</h2>
  <p>Record what you have studied and practised. Progress stays on this browser and is not a verified enrolment or formal completion record.</p>
  <p aria-live="polite"><strong>{ready?percent+'%':'Loading…'}</strong> self-reported progress · {completed} of {sections.length} checkpoints</p>
  <progress value={completed} max={sections.length} aria-label="Self-reported course progress"/>
  <div className="progressItems">{sections.map(s=><label key={s}>
    <input type="checkbox" checked={checked[s]===true} onChange={event=>persist({label:s,checked:event.target.checked})}/><span>{s}</span>
  </label>)}</div>
  <div className="progressControls">
   <button type="button" onClick={reset}>{confirmReset?'Confirm reset':'Reset progress'}</button>
   {confirmReset&&<button type="button" onClick={()=>{setConfirmReset(false);setStatus('Reset cancelled.')}}>Cancel</button>}
  </div>
  {status&&<p role="status" aria-live="polite">{status}</p>}
  <p className="progressDisclaimer">Only mark an item complete after recording relevant evidence. Official completion requires authenticated enrolment and approved assessment.</p>
 </section>;
}
