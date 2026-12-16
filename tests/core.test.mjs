import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {addRun, acceptBatch, confirmReference, correct, csv, decide, emptyProject, evaluation, restore,
  selectedRecords, sourcePack, stats, validateResponse, validated} from '../app/core.mjs';

const read=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const fixture=read('evidence/examples/classified.json');
const annotated=read('reference/answers.json');
const schemas=Object.fromEntries(['run','extraction','classification','report'].map(k=>[k,read(`schemas/${k}.schema.json`)]));
const env={notes:read('data/complaints.json'),batches:read('data/batches.json'),taxonomy:read('data/taxonomy.json'),schemas};
const all=annotated.map(a=>a.record);
const packet=(records,batch_id='TEST')=>({...fixture,batch_id,records});
const manifest=(records=all,options={})=>({run_id:'test-only',tool:'ChatGPT',model:'test fixture',
  run_date:'2025-01-01',source_pack_version:'surat-1',stage:'controlled',purpose:'production',prompt_version:'v3',
  elapsed_seconds:1,session_ref:'test only',settings:'test only',friction:'',batch_id:'TEST',
  input_ids:records.map(r=>r.complaint_id),raw:JSON.stringify(packet(records)),...options});

test('batch acceptance preserves individual decisions and requires each safety acknowledgement',()=>{
  const p=emptyProject(), safety=all.find(r=>r.safety_flag);
  const run=addRun(p,manifest([...all.slice(0,4),safety]),[],env);
  decide(p,run,all[0].complaint_id,'rejected','AB',false,env);
  decide(p,run,all[1].complaint_id,'accepted','AB',false,env);
  decide(p,run,all[2].complaint_id,'review','AB',false,env);
  const before=structuredClone(p.decisions);
  assert.throws(()=>acceptBatch(p,run,'AB',[],env),/additional safety review/);
  assert.deepEqual(p.decisions,before);
  assert.equal(acceptBatch(p,run,'AB',[safety.complaint_id],env),2);
  assert.equal(acceptBatch(p,run,'AB',[safety.complaint_id],env),0);
  assert.deepEqual(p.decisions.slice(0,3),before);
  assert.equal(selectedRecords(restore(p,env),env).length,3);
});

test('all 100 stable notes and draft references validate against exact source',()=>{
  assert.equal(env.notes.length,100);
  assert.equal(new Set(env.notes.map(n=>n.complaint_id)).size,100);
  assert.equal(env.notes.at(0).complaint_id,'C001');assert.equal(env.notes.at(-1).complaint_id,'C100');
  assert.deepEqual(validateResponse(manifest().raw,manifest(),env).errors,[]);
  assert.ok(annotated.every(a=>a.human_confirmed===false));
  assert.equal(env.batches.audit.length,30);assert.equal(env.batches.reliability.length,12);
  assert.equal(new Set(env.batches.audit.map(id=>all.find(r=>r.complaint_id===id).primary_cause_code)).size,10);
});

test('malformed JSON and invalid shapes, versions, enums and evidence are actionable',()=>{
  const r=structuredClone(all[0]), m=manifest([r]);
  const checks=[
    ['{ raw','Invalid JSON'],
    [JSON.stringify({...packet([r]),taxonomy_version:'2.0'}),'taxonomy_version'],
    [JSON.stringify(packet([{...r,unknownField:true}])),'unexpected field'],
    [JSON.stringify(packet([{...r,issue_summary:3}])),'expected string'],
    [JSON.stringify(packet([{...r,return_status:'refunded'}])),'allowed values'],
    [JSON.stringify(packet([{...r,secondary_cause_codes:[r.primary_cause_code]}])),'secondary includes'],
    [JSON.stringify(packet([{...r,evidence:{...r.evidence,order_id:null}}])),'order_id must appear'],
    [JSON.stringify(packet([{...r,evidence:{...r.evidence,category:all[1].evidence.category}}])),'exact source'],
    [JSON.stringify(packet([])),'item(s) required'],
    [JSON.stringify(packet([r],'OTHER')),'batch_id must be'],
  ];
  for(const [raw,message] of checks) assert.ok(validateResponse(raw,m,env).errors.some(e=>e.includes(message)),message);
});

test('duplicate IDs, missing cases and outside-batch cases fail',()=>{
  const m=manifest(all.slice(0,2));
  const problems=validateResponse(JSON.stringify(packet([all[0],all[0],all[2]])),m,env).errors.join('\n');
  assert.match(problems,/duplicate complaint ID/);
  assert.match(problems,/expected record missing/);
  assert.match(problems,/unexpected complaint ID/);
});

test('return requests and unknowns stay out of the decided-outcome denominator',()=>{
  const rows=['returned','return_requested','unknown','no_return'].map((return_status,i)=>
    ({...all[i],primary_cause_code:'C01',return_status,secondary_cause_codes:[]}));
  const rollup=stats([...rows,rows[0]],env.taxonomy.categories);
  const row=rollup.table.find(r=>r.code==='C01');
  assert.equal(rollup.total,4);assert.equal(row.returned,1);assert.equal(row.return_requested,1);
  assert.equal(row.unknown,1);assert.equal(row.no_return,1);assert.equal(row.share,0.25);
  assert.equal(row.knownDenominator,2);assert.equal(row.knownShare,0.5);
  assert.deepEqual(stats(rows,env.taxonomy.categories),rollup);
});

test('raw failure retained, correction audited, and duplicate import rejected',()=>{
  const p=emptyProject(), r=all[0], m=manifest([r],{raw:'broken JSON'});
  const run=addRun(p,m,[],env);
  assert.throws(()=>addRun(p,{...m,run_id:'dup'},[],env),/Identical import/);
  assert.throws(()=>decide(p,run,r.complaint_id,'accepted','QA',true,env),/Validate/);
  const after=JSON.stringify(packet([r]));
  correct(run,after,'JSON corrected','QA');
  assert.equal(run.manifest.raw,'broken JSON');
  assert.equal(run.corrections[0].before,'broken JSON');
  assert.equal(run.corrections[0].after,after);
  assert.ok(validated(run,env).batch);
});

test('warn on missed safety language and require acknowledgement on acceptance',()=>{
  const r=structuredClone(all.find(rec=>rec.safety_flag));
  r.safety_flag=false;r.evidence.safety=null;
  const project=emptyProject(), run=addRun(project,manifest([r]),[],env);
  assert.ok(validated(run,env).warnings[r.complaint_id]);
  assert.throws(()=>decide(project,run,r.complaint_id,'accepted','QA',false,env),/safety review/);
  decide(project,run,r.complaint_id,'accepted','QA',true,env);
  assert.equal(selectedRecords(project,env).length,1);
});

test('an explicit new accepted version replaces one selected record, with backup round-trip',()=>{
  const p=emptyProject(), r=all[0], run=addRun(p,manifest([r]),[],env);
  decide(p,run,r.complaint_id,'accepted','QA',true,env);
  correct(run,JSON.stringify(packet([{...r,issue_summary:'Short reviewer summary'}])),'Clarify summary','QA');
  assert.equal(selectedRecords(p,env)[0].issue_summary,r.issue_summary);
  decide(p,run,r.complaint_id,'accepted','QA',true,env);
  const restored=restore(JSON.parse(JSON.stringify(p)),env);
  assert.deepEqual(restored,p);
  assert.equal(selectedRecords(restored,env).length,1);
  assert.equal(selectedRecords(restored,env)[0].issue_summary,'Short reviewer summary');
});

test('examples cannot enter recorded evidence, including if workspace flag is edited',()=>{
  const p=emptyProject(true);
  addRun(p,manifest(fixture.records,{tool:'EXAMPLE fixture',elapsed_seconds:null,run_date:null}),[],env);
  assert.deepEqual(restore(p,env,true),p);
  assert.throws(()=>restore(p,env),/evidence mode/);
  assert.throws(()=>restore({...p,example:false},env),/separate workspaces/);
  assert.deepEqual(evaluation(emptyProject(),env).rows,[]);
});

test('distinct reliability sessions score only human-confirmed labels and stay outside aggregation',()=>{
  const records=env.batches.reliability.map(id=>all.find(r=>r.complaint_id===id));
  const m=manifest(records,{purpose:'reliability'}), p=emptyProject();
  const run=addRun(p,m,[],env);
  addRun(p,{...m,run_id:'test-repeat',session_ref:'second isolated test'},[],env);
  assert.throws(()=>addRun(p,{...m,run_id:'dup',raw:m.raw+' '},[],env),/session is already/);
  assert.throws(()=>decide(p,run,records[0].complaint_id,'accepted','QA',true,env),/production/);
  assert.equal(evaluation(p,env).rows[0].scores.denominator,0);
  const r=records[0];
  confirmReference(p,r.complaint_id,{primary:r.primary_cause_code,status:r.return_status,alternatives:[]},'QA',env);
  const result=evaluation(p,env);
  assert.equal(result.rows[0].scores.category,1);
  assert.equal(result.rows[0].scores.pending,11);
  assert.equal(result.groups[0].pairs,12);
  assert.equal(result.groups[0].category,12);
  assert.deepEqual(selectedRecords(p,env),[]);
});

test('source packs include only ID and note and CSV guards formulas',()=>{
  const text=sourcePack(env.notes,['C099'],'TEST');
  assert.match(text,/<script>window.textileTrackExecuted=true<\/script>/);
  assert.doesNotMatch(text,/acceptable_alternatives|primary_cause_code|return_status|reference\/answers/);
  assert.match(csv([['=3+7','  - 1','normal']]),/"'=3\+7","'  - 1","normal"/);
});

test('controlled prompt revisions change only their intended blocks',()=>{
  for(const stage of ['extraction','classification','controlled','report','repair']) {
    const versions=[1,2,3].map(n=>readFileSync(new URL(`../prompts/${stage}-${n}.txt`,import.meta.url),'utf8'));
    const hideTaxonomy=x=>x.replace(/Fixed taxonomy v1\.0\n[\s\S]+?\n\nReturn-status guidance/,'TAXONOMY');
    const hideOutcomes=x=>x.replace(/Return-status guidance\n[\s\S]+?\n\nEXAMPLES/,'OUTCOMES');
    assert.equal(hideTaxonomy(versions[0]),hideTaxonomy(versions[1]));
    assert.equal(hideOutcomes(versions[1]),hideOutcomes(versions[2]));
    for(const s of versions) assert.ok(['ROLE','CONTEXT','TASK','CONSTRAINTS','EXAMPLES','FORMAT'].every(h=>s.startsWith(h+'\n')||s.includes('\n'+h+'\n')));
  }
});
