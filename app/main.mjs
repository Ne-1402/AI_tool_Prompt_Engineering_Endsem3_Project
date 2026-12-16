import {addRun, acceptBatch, acceptReport, confirmReference, correct, csv, decide, emptyProject, evaluation,
  isFinal, metadata, outcomes, pendingBatchRecords, previousRecords, recordVersion, reportsFor, restore, selectedRecords,
  sourcePack, stats, validated} from './core.mjs?v=5';

const $=id=>document.getElementById(id);
const portable=globalThis.textileTrackBuild;
const get=async (path,format='json')=>{
  if (portable) {
    if (!Object.hasOwn(portable.resources,path)) throw new Error(`File missing from build: ${path}`);
    const text=portable.resources[path];
    return format==='json'?JSON.parse(text):text;
  }
  const response=await fetch(path);
  if (!response.ok) throw new Error(`Could not load ${path} (${response.status})`);
  return response[format]();
};
const pretty=value=>JSON.stringify(value,null,2);
const notice=message=>{ $('notice').textContent=message; };
const safe=fn=>async event=>{
  try { await fn(event); } catch (error) { notice(error.message); }
};
const node=(tag,content,attributes={})=>{
  const element=document.createElement(tag);
  if (content!==undefined) element.textContent=content;
  for (const [key,value] of Object.entries(attributes)) element.setAttribute(key,value);
  return element;
};
const append=(parent,...children)=>{parent.append(...children);return parent;};
function connectFile(link,path){
  if (portable?.downloads[path]) {
    link.href=portable.downloads[path];
    link.download=path.split('/').at(-1);
  }
  return link;
}
const list=(items)=>append(node('ul'),...items.map(t=>node('li',t)));
const details=(title,body)=>append(node('details'),node('summary',title),body);
const button=(label,action,style='secondary')=>{
  const b=node('button',label,{type:'button',class:style});
  b.addEventListener('click',safe(action));
  return b;
};
const makeTable=(headers,rows)=>{
  const header=append(node('tr'),...headers.map(x=>node('th',x,{scope:'col'})));
  const body=append(node('tbody'),...rows.map(row=>append(node('tr'),...row.map(x=>node('td',String(x??'—'))))));
  return append(node('div',undefined,{class:'table-scroll',tabindex:'0'}),append(node('table'),append(node('thead'),header),body));
};
const field=(label,el)=>append(node('label',label),el);
const select=(options,selected)=>{
  const el=append(node('select'),...options.map(([value,label])=>node('option',label,{value})));
  if(selected!==undefined) el.value=selected;
  return el;
};
const download=(filename,text,type='text/plain')=>{
  const url=URL.createObjectURL(new Blob([text],{type}));
  const link=node('a',undefined,{href:url,download:filename});
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};

let env, project, annotations, fixture, example, prepared, currentRun;
let preparation=0, correctionToOpen;
const namespace='textiletrack.v1.';
function browserStorage(){
  try {
    const storage=window.localStorage;
    const probe=namespace+'storage-probe';
    storage.setItem(probe,'ok');
    storage.removeItem(probe);
    return storage;
  } catch {
    $('storage-note').hidden=false;
    $('storage-note').textContent='Browser storage is unavailable. Download a project JSON backup before closing this page.';
    const memory=new Map();
    return {getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)};
  }
}
let storage;
const runId=()=>crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
const key=()=>namespace+(example?'example':'actual');
const save=()=>storage.setItem(key(),pretty({...project,example}));
const noteFor=id=>env.notes.find(n=>n.complaint_id===id)?.note;
const accepted=()=>selectedRecords(project,env);
const filename=name=>`textiletrack-${example?'EXAMPLE':'actual'}-${name}`;
const modeTitle=()=>example?'Synthetic demonstration · example data':'Recorded evidence · synthetic inputs';

function beginExample() {
  const p=emptyProject(true);
  const m={run_id:'EXAMPLE-REFERENCE',tool:'EXAMPLE fixture',model:'not applicable',run_date:null,
    settings:'Synthetic demonstration fixture. No external session.',friction:'',elapsed_seconds:null,session_ref:'EXAMPLE',
    source_pack_version:env.batches.version,stage:'controlled',purpose:'production',prompt_version:'v3',
    batch_id:fixture.batch_id,input_ids:fixture.records.map(r=>r.complaint_id),raw:pretty(fixture)};
  const run=addRun(p,m,[],env);
  for(const r of fixture.records) decide(p,run,r.complaint_id,'accepted','EXAMPLE',true,env,'2025-01-01T00:00:00Z');
  return p;
}

function loadMode() {
  const stored=storage.getItem(key());
  project=stored?restore(JSON.parse(stored),env,example):example?beginExample():emptyProject();
  prepared=null;
  preparation++;
  correctionToOpen=null;
  currentRun=project.runs.at(-1)?.manifest.run_id;
  $('prepared').hidden=true;
  $('import-form').hidden=true;
  $('import-form').reset();
  $('mode-label').textContent=modeTitle();
  $('mode').textContent=example?'Open recorded evidence':'Open synthetic demonstration';
  $('mode').disabled=false;
  render();
}

const pct=x=>x===null?'—':`${(x*100).toFixed(1)}%`;
function rankTable(table) {
  return makeTable(['Primary category','Accepted','Returned','Requested','No return','Unknown','Returned / accepted','Returned / decided','Secondary issues'],
    table.map(x=>[`${x.code} · ${x.label}`,x.count,x.returned,x.return_requested,x.no_return,x.unknown,
      x.count?`${x.returned}/${x.count} · ${pct(x.share)}`:'—',
      x.knownDenominator?`${x.returned}/${x.knownDenominator} · ${pct(x.knownShare)}`:'—',x.secondary]));
}
function sourceMill(id) {
  const source=noteFor(id);
  return ['Tapi Mill','Saffron Mill'].find(m=>source.includes('Mill on dispatch slip '+m)) ?? 'unknown';
}
function dashboard() {
  const mill=$('mill').value;
  const matches=id=>!mill || sourceMill(id)===mill;
  const records=accepted().filter(r=>matches(r.complaint_id));
  const decisions=new Map(project.decisions.map(d=>[d.id,d.decision]));
  const valid=new Map(), attempted=new Set();
  for (const run of project.runs.filter(r=>isFinal(r.manifest.stage) && r.manifest.purpose==='production')) {
    run.manifest.input_ids.filter(matches).forEach(id=>attempted.add(id));
    for (const rec of validated(run,env).batch?.records ?? []) if(matches(rec.complaint_id)) valid.set(rec.complaint_id,run);
  }
  const inputIds=env.notes.filter(n=>matches(n.complaint_id)).map(n=>n.complaint_id);
  const extracted=previousRecords(project,'classification',inputIds,env);
  const classified=new Set([...valid.keys(),...records.map(r=>r.complaint_id)]);
  const pending=[...valid].filter(([id])=>!decisions.has(id)||decisions.get(id)==='review');
  const numbers=[['Input notes',inputIds.length],['Extracted',extracted.length],['Classified',classified.size],
    ['Failed or rejected', [...attempted].filter(id=>!valid.has(id) && decisions.get(id)!=='accepted' || decisions.get(id)==='rejected').length],
    ['Pending review',pending.length],['Accepted',records.length]];
  $('metrics').replaceChildren(...numbers.map(([label,x])=>append(node('div',undefined,{class:'metric'}),node('strong',x),node('span',label))));
  const nextIds=extracted.map(r=>r.complaint_id).filter(id=>!classified.has(id)).slice(0,10);
  const actions=$('overview-actions');
  actions.replaceChildren();
  if(nextIds.length) actions.append(button('Prepare classification',()=>prepareClassification(nextIds)));
  if(pending.length) actions.append(button('Review classifications',()=>{
    currentRun=pending[0][1].manifest.run_id;
    location.hash='review';
  }));
  actions.hidden=example || !actions.childElementCount;
  const s=stats(records,env.taxonomy.categories);
  const frequent=[...s.table].sort((a,b)=>b.count-a.count || a.code.localeCompare(b.code));
  const leader=(rows,key)=>rows[0][key]?rows.filter(r=>r[key]===rows[0][key]).map(r=>r.code).join(', '):'none yet';
  $('rank-note').textContent=`Most frequent: ${leader(frequent,'count')}. Most confirmed returns: ${leader(s.table,'returned')}. Decided outcomes include returned and no_return only. Missing accepted metadata (${s.total} records): ${Object.entries(s.missing).map(([k,v])=>`${k} ${v}`).join(' · ')}.`;
  $('rank').replaceChildren(rankTable(s.table));
}

function library() {
  const q=$('search').value.trim().toLowerCase(), subset=$('subset').value,mill=$('dataset-mill').value;
  const notes=env.notes.filter(n=>(subset==='all'||env.batches[subset].includes(n.complaint_id)) &&
    (!mill || sourceMill(n.complaint_id)===mill) && (n.complaint_id+' '+n.note).toLowerCase().includes(q));
  $('source-count').textContent=`${notes.length} matching notes`;
  $('notes').replaceChildren(...notes.map(n=>details(`${n.complaint_id} · ${sourceMill(n.complaint_id)==='unknown'?'Mill unspecified':sourceMill(n.complaint_id)}`,node('p',n.note,{class:'source'}))));
}

const formValues=form=>Object.fromEntries(new FormData(form));
function showBatchSettingsWarning() {
  const settings=formValues($('batch-form'));
  $('batch-settings-warning').hidden=!prepared || Object.keys(settings).every(key=>settings[key]===prepared.settings[key]);
}
function showStageHelp() {
  const help=$('stage-help');
  const messages={
    repair:'The prompt uses the selected run in Review queue. Its corrected reply goes into Revised JSON on that run.'
  };
  help.textContent=messages[$('batch-form').elements.stage.value] ?? '';
  help.hidden=!help.textContent;
}
async function prepareWithFeedback(form) {
  const status=$('prepare-error');
  status.hidden=true;
  showStageHelp();
  try { await prepare(form); }
  catch (error) {
    status.textContent=error.message;
    status.hidden=false;
  }
}
async function prepare(form) {
  const request=++preparation;
  prepared=null;
  $('prepared').hidden=true;
  $('import-form').hidden=true;
  $('import-form').elements.raw.value='';
  const settings=formValues(form);
  const {stage,version,ids}=settings;
  let idList=ids.trim().split(/[\s,]+/).filter(Boolean).map(id=>id.toUpperCase());
  const repairRun=stage==='repair'?project.runs.find(r=>r.manifest.run_id===currentRun):null;
  if (stage==='repair' && !repairRun) throw new Error('Open Review queue and select the run you want to repair.');
  if (repairRun) idList=repairRun.manifest.input_ids;
  if (!idList.length || new Set(idList).size!==idList.length || idList.some(id=>!noteFor(id))) throw new Error('Enter unique IDs from C001 through C100.');
  const batch_id=repairRun?.manifest.batch_id ?? `P-${idList.join('-')}`;
  const prior=repairRun?.prior ?? previousRecords(project,stage,idList,env);
  if (stage==='classification' && prior.length!==idList.length) {
    const ready=new Set(prior.map(r=>r.complaint_id));
    const missing=idList.filter(id=>!ready.has(id)).join(', ');
    throw new Error(`Save a valid extraction for ${missing} before preparing classification.`);
  }
  const repairStage=repairRun?.manifest.stage;
  const template=await get(`../prompts/${stage}-${version.slice(1)}.txt`,'text');
  if(request!==preparation) return;
  const replacements={
    BATCH_ID:batch_id,INPUT_IDS:idList.join(', '),PRIOR:pretty(prior),
    STATS:pretty(repairStage==='report'?stats(prior,env.taxonomy.categories):{}),
    RAW:repairRun?recordVersion(repairRun,repairRun.corrections.length):'',
    ERRORS:repairRun?validated(repairRun,env).errors.join('\n')||'Use the documented human review findings when correcting.':'',
    CONTRACT:repairRun?pretty(env.schemas[isFinal(repairStage)?'classification':repairStage]):''
  };
  const prompt=template.replace(/\{\{([A-Z_]+)\}\}/g,(_,name)=>replacements[name]);
  const source=sourcePack(env.notes,idList,batch_id);
  prepared={stage,version,input_ids:idList,batch_id,prior,prompt,source,settings,repairRunId:repairRun?.manifest.run_id};
  $('batch-title').textContent=`${batch_id.length>80?'Production batch':batch_id} · ${stage} · ${version}`;
  $('batch-detail').textContent=`${idList.length} synthetic notes · source pack ${env.batches.version}`+(repairRun?' · Paste the revised response into the correction form for the original run.':'');
  $('prompt-text').value=prompt;
  $('source-text').value=source;
  $('prepared').hidden=false;
  $('import-form').hidden=!!repairRun || example;
  $('import-guide').hidden=false;
  $('import-help').textContent=repairRun
    ? 'Paste the repaired reply into Revised JSON on the original run. Saving the correction keeps the original reply.'
    : example
    ? 'Response import is available in Recorded evidence. Switch workspaces to bring back the tool’s reply for this batch.'
    : 'After the tool replies, come back here and paste its complete answer into Original response.';
  $('continue-to-import').textContent=repairRun?'Paste corrected response':example?'Switch to recorded evidence':'Paste tool response';
  showBatchSettingsWarning();
}

function prepareClassification(ids,version) {
  const form=$('batch-form');
  form.elements.stage.value='classification';
  form.elements.ids.value=ids.join(', ');
  if(version) form.elements.version.value=version;
  location.hash='batch';
  return prepareWithFeedback(form);
}

function renderRun() {
  const picker=$('run-picker');
  picker.replaceChildren(...project.runs.slice().reverse().map(r=>{
    const m=r.manifest;
    return node('option',`${example?'Example':m.tool} · ${m.stage} · ${m.purpose} · ${m.session_ref}`,{value:m.run_id});
  }));
  if(currentRun) picker.value=currentRun;
  const out=$('run');
  const run=project.runs.find(r=>r.manifest.run_id===currentRun);
  if(!run) {out.replaceChildren(node('p','No responses recorded in this workspace.'));return;}
  const v=validated(run,env);
  const m=run.manifest;
  const displayMeta={...m};delete displayMeta.raw;
  out.replaceChildren(node('p',v.batch?'Schema and evidence checks passed':'Validation failed',{class:v.batch?'status ok':'status bad'}),
    node('p','Exact quotes and schema checks still require a semantic review.'),
    details('Run manifest',node('pre',pretty(displayMeta))),details('Original response',node('pre',m.raw)));
  if(v.errors.length) out.append(list(v.errors));
  if(run.corrections.length) out.append(details('Correction history · before and after',node('pre',pretty(run.corrections))));
  const edit=node('textarea',undefined,{rows:'7'});
  edit.value=recordVersion(run,run.corrections.length);
  const reason=node('input'), initials=node('input');
  const form=append(node('div'),field('Revised JSON',edit),field('Correction reason',reason),field('Reviewer initials',initials),
    button('Save correction',()=>{
      correct(run,edit.value,reason.value,initials.value);
      save();render();
      notice('Correction version saved. Existing accepted selections stay tied to the reviewed version until you select a replacement.');
    }));
  const correction=details('Record a corrected response',form);
  out.append(correction);
  if (correctionToOpen===m.run_id) {
    correctionToOpen=null;
    correction.open=true;
    edit.focus();
  }
  out.append(button('Open repair prompt',()=>{
    $('batch-form').elements.stage.value='repair';
    location.hash='batch';
    return prepareWithFeedback($('batch-form'));
  }));
  if(!v.batch) return;
  if(m.stage==='extraction') {
    out.append(append(node('div',undefined,{class:'actions'}),node('span','Extraction saved. Classify the complaints, then accept the classifications you want counted in Overview.',{class:'muted'}),
      button('Prepare classification for this batch',()=>prepareClassification(m.input_ids,m.prompt_version))));
  }
  if(m.stage==='report') {
    const reviewer=node('input');
    const prior=v.batch.records.map(r=>`${r.complaint_id}: ${noteFor(r.complaint_id)}`).join('\n\n');
    out.append(makeTable(['Draft report','Source notes'],[[pretty(v.batch),prior]]),field('Reviewer initials',reviewer),
      button('Approve report prose',()=>{
        acceptReport(project,run,reviewer.value,env);save();render();notice('Report draft approved for export.'); 
      }));
    return;
  }
  const decisions=new Map(project.decisions.map(d=>[d.id,d]));
  const canAccept=isFinal(m.stage) && m.purpose==='production';
  const pending=canAccept && v.batch.records.length>1?pendingBatchRecords(project,v.batch.records):[];
  const pendingIds=new Set(pending.map(r=>r.complaint_id));
  const pendingDetails=[];
  const safetyChecks=new Map();
  if(pending.length) {
    out.append(append(node('div',undefined,{class:'actions'}),button('Review batch',()=>{
      for(const entry of pendingDetails) entry.open=true;
      pendingDetails[0].querySelector('summary').focus();
    }),node('span',`${pending.length} pending complaints. Review their sources and claims, then sign off below.`,{class:'muted'})));
  }
  for(const r of v.batch.records) {
    const id=r.complaint_id,d=decisions.get(id);
    const status=d && d.runId===m.run_id && d.version===run.corrections.length?d.decision:'awaiting review';
    const columns=append(node('div',undefined,{class:'fields split'}),
      append(node('div'),node('h3','Original note'),node('p',noteFor(id),{class:'source'})),
      append(node('div'),node('h3','Extracted claims and evidence'),node('pre',pretty(r))));
    if(v.warnings[id]) columns.append(node('p',v.warnings[id],{class:'status'}));
    if(canAccept) {
      const reviewer=node('input'), safety=node('input',undefined,{type:'checkbox'});
      const box=append(node('div'),field('Reviewer initials',reviewer));
      if(r.safety_flag || v.warnings[id]) {
        safetyChecks.set(id,safety);
        box.append(append(node('label'),safety,'I reviewed the safety concern against the source and recorded any needed escalation.'));
      }
      const reviewButton=(label,value)=>button(label,()=>{
        decide(project,run,id,value,reviewer.value,safety.checked,env);
        save();render();notice(`${id} · ${value}`);
      });
      columns.append(append(box,append(node('div',undefined,{class:'actions'}),
        reviewButton('Accept this version','accepted'),reviewButton('Keep in review','review'),reviewButton('Reject','rejected'))));
    }
    const entry=details(`${id} · ${canAccept?status:'validated output'}${r.safety_flag||v.warnings[id]?' · safety review':''}`,columns);
    out.append(entry);
    if(pendingIds.has(id)) pendingDetails.push(entry);
  }
  if(pending.length) {
    const initials=node('input'), reviewed=node('input',undefined,{type:'checkbox'});
    const panel=append(node('section',undefined,{class:'panel',id:'batch-acceptance'}),
      node('h3','Accept reviewed batch'),
      node('p',`${pending.length} pending complaints in this version. Use the individual controls for any complaints you want to reject or review later.`),
      field('Batch reviewer initials',initials),
      append(node('label'),reviewed,'I reviewed the source and claims for every pending complaint in this batch.'),
      button('Accept reviewed batch',()=>{
        if(!reviewed.checked) throw new Error('Confirm that you reviewed every pending complaint.');
        const safety=[...safetyChecks].filter(([,box])=>box.checked).map(([id])=>id);
        const count=acceptBatch(project,run,initials.value,safety,env);
        save();render();notice(`Accepted ${count} complaints. Overview totals have updated.`);
      },''));
    out.append(panel);
  }
}

function exportAcceptedReports() {
  const rows=accepted(), s=stats(rows,env.taxonomy.categories);
  const approved=new Map(project.reports.map(d=>[d.runId,d]));
  const current=new Map(rows.map(r=>[r.complaint_id,r]));
  const prose=[];
  for(const d of approved.values()) {
    const run=project.runs.find(r=>r.manifest.run_id===d.runId);
    if(run.prior.every(r=>pretty(current.get(r.complaint_id))===pretty(r))) {
      const b=validated(run,env,d.version).batch;
      if(b) prose.push({approval:d,draft:b});
    }
  }
  const reports=reportsFor(rows,env.notes);
  download(filename('reports.json'),pretty({example,statistics:s,reports,approved_external_prose:prose}),'application/json');
}

function renderEvaluation() {
  const {rows,groups}=evaluation(project,env);
  $('eval-runs').replaceChildren(node('h2','Recorded experimental runs'),
    rows.length?makeTable(['Run / session','Purpose','Tool · version','Schema','Coverage + evidence','Category accuracy','Return accuracy','Pending cases','Seconds'],
      rows.map(x=>[x.manifest.session_ref,x.manifest.purpose,`${x.manifest.tool} · ${x.manifest.prompt_version}`,x.schemaValid?'Passed':'Failed',x.valid?'Passed':'Failed',
        x.scores.denominator?`${x.scores.category}/${x.scores.denominator}`:'Pending',
        x.scores.denominator?`${x.scores.return}/${x.scores.denominator}`:'Pending',x.scores.pending,x.manifest.elapsed_seconds])):
      node('p','Pending real ChatGPT and NotebookLM runs.'),
    node('p','Use the workbook to record unsupported claims, correctness scores, duration breakdowns and current product facts.'),
    connectFile(node('a',portable?'Download workbook':'Open workbook',{href:'../exports/TextileTrack.xlsx'}),'../exports/TextileTrack.xlsx'));
  $('eval-reliability').replaceChildren(node('h2','Reliability · within matched conditions'),
    groups.length?makeTable(['Conditions','Recorded / target','Schema pass / recorded','All checks pass / recorded','Category agreement','Return agreement'],
      groups.map(x=>[x.key,`${x.runs}/10`,`${x.schemaValid}/${x.runs}`,`${x.valid}/${x.runs}`,x.pairs?`${x.category}/${x.pairs}`:'Pending',x.pairs?`${x.returns}/${x.pairs}`:'Pending'])):
      node('p','Pending ten fresh runs of the same prompt and 12-note source pack.'));
  for(const group of groups.filter(x=>x.changes.length)) $('eval-reliability').append(details(`Field changes · ${group.key}`,makeTable(
    ['Complaint','Run A','Run B','Category A','Category B','Status A','Status B'],group.changes)));
}

function referenceForm(selected=env.batches.audit[0]){
  const form=$('confirm-form');
  const choices=[...new Set([...env.batches.audit,...env.batches.reliability])].sort();
  const id=select(choices.map(x=>[x,x]),selected);
  id.onchange=()=>referenceForm(id.value);
  const a=annotations.find(x=>x.record.complaint_id===selected);
  const c=project.confirmations[selected];
  const primary=select(Object.keys(env.taxonomy.categories).map(x=>[x,x]),c?.primary??a.record.primary_cause_code);
  const status=select(outcomes.map(x=>[x,x]),c?.status??a.record.return_status);
  const alternatives=node('input'), reviewer=node('input');
  alternatives.value=(c?.alternatives??a.acceptable_alternatives).join(', ');
  reviewer.value=c?.reviewer??'';
  form.replaceChildren(field('Complaint ID',id),node('p',noteFor(selected),{class:'source'}),
    details('Draft reference annotation · local only',node('pre',pretty(a))),
    append(node('div',undefined,{class:'fields'}),field('Primary code',primary),field('Return status',status),
      field('Acceptable alternatives, if any',alternatives),field('Reviewer initials',reviewer)),
    node('p',c?`Confirmed by ${c.reviewer} on ${c.at}`:'Awaiting confirmation'),
    button('Confirm against source',()=>{
      if(example) throw new Error('Record reference confirmations in the recorded-evidence workspace.');
      confirmReference(project,selected,{primary:primary.value,status:status.value,alternatives:alternatives.value.split(/[\s,]+/).filter(Boolean)},reviewer.value,env);
      save();referenceForm(selected);renderEvaluation();notice(`${selected} reference labels confirmed.`);
    }));
}
function checklist(){
  $('export-reports').disabled=accepted().length===0;
  const actual=example?emptyProject():project;
  const runs=actual.runs.map(r=>r.manifest);
  const count=(purpose,tool)=>runs.filter(m=>m.purpose===purpose&&(!tool||m.tool===tool)).length;
  $('checklist').replaceChildren(list([
    'Generated · app, 100-note source pack, draft local key, 15 prompts, workbook, draft PDF and example reports.',
    `Recorded · ${env.batches.audit.filter(id=>actual.confirmations[id]).length}/30 audit labels confirmed. Complete claim-level review in the workbook.`,
    `Recorded · tool comparison sessions: ChatGPT ${count('comparison','ChatGPT')}, NotebookLM ${count('comparison','NotebookLM')}. Confirm matched conditions in the workbook.`,
    `Recorded · ${count('reliability')} reliability attempts. Verify ten under one set of conditions and review hallucinations.`,
    `Recorded · improvement attempts v1→v2: ${count('v1-v2')}, v2→v3: ${count('v2-v3')}. Check both sides of each comparison.`,
    `Recorded · ${example?0:accepted().length} accepted actual production outputs. Export at least 20 after source review.`,
    'Pending manual evidence · timing comparison, native pivot, product-fact verification, genuine evidence captures and final report review.'
  ]));
}

function render(){
  const routes=['dashboard','dataset','batch','review','evaluation','project'];
  const route=routes.includes(location.hash.slice(1))?location.hash.slice(1):'dashboard';
  for(const id of routes) $(id).hidden=id!==route;
  for(const link of document.querySelectorAll('[data-route]')) {
    if(link.dataset.route===route) link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  }
  const renderers={dashboard,dataset:library,review:renderRun,evaluation:renderEvaluation,project:checklist};
  renderers[route]?.();
  if(route==='evaluation' && !$('confirm-form').children.length) referenceForm();
}

async function init(){
  if (portable) {
    $('storage-note').hidden=false;
    for (const link of document.querySelectorAll('[data-project-file]')) connectFile(link, link.getAttribute('href'));
  }
  storage=browserStorage();
  const [notes,taxonomy,batches,answers,exampleBatch,...schemas]=await Promise.all([
    get('../data/complaints.json'),get('../data/taxonomy.json'),get('../data/batches.json'),
    get('../reference/answers.json'),get('../evidence/examples/classified.json'),
    ...['run','extraction','classification','report'].map(x=>get(`../schemas/${x}.schema.json`))
  ]);
  env={notes,taxonomy,batches,schemas:Object.fromEntries(['run','extraction','classification','report'].map((x,i)=>[x,schemas[i]]))};
  annotations=answers;fixture=exampleBatch;
  example=storage.getItem(namespace+'mode')!=='actual';
  loadMode();
  const setMode=next=>{
    example=next;storage.setItem(namespace+'mode',example?'example':'actual');
    $('confirm-form').replaceChildren();notice('');loadMode();
  };
  $('mode').onclick=safe(()=>setMode(!example));
  $('continue-to-import').onclick=safe(async()=>{
    if(prepared?.repairRunId) {
      currentRun=correctionToOpen=prepared.repairRunId;
      if(location.hash==='#review') renderRun();else location.hash='review';
      return;
    }
    if(example) {
      if(!prepared || prepared.stage==='repair') return;
      const form=$('batch-form');
      for(const [name,value] of Object.entries(prepared.settings)) form.elements[name].value=value;
      setMode(false);
      await prepareWithFeedback(form);
    }
    if(!$('import-form').hidden) $('import-form').elements.raw.focus();
  });
  window.addEventListener('hashchange',render);
  for(const id of ['search','subset','dataset-mill']) $(id).addEventListener('input',library);
  $('mill').onchange=dashboard;
  $('batch-form').addEventListener('input',()=>{
    showBatchSettingsWarning();
    showStageHelp();
    $('prepare-error').hidden=true;
  });
  showStageHelp();
  $('batch-form').onsubmit=safe(e=>{e.preventDefault();return prepareWithFeedback(e.target);});
  for(const kind of ['prompt','source']) $(`copy-${kind}`).onclick=safe(async()=>{
    try {await navigator.clipboard.writeText(prepared[kind]);notice(`Copied ${kind}.`);}
    catch {$(`${kind}-text`).select();notice('Clipboard unavailable. Copy the selected text or download the plain-text pack.');}
  });
  $('save-text').onclick=()=>download(filename('batch.txt'),prepared.prompt+'\n\n--- SOURCE NOTES ---\n\n'+prepared.source);
  $('response-file').onchange=safe(async e=>{
    const file=e.target.files[0];
    if(file) $('import-form').elements.raw.value=await file.text();
  });
  $('import-form').onsubmit=safe(e=>{
    e.preventDefault();
    if(example || !prepared || prepared.stage==='repair') throw new Error('Prepare a recorded-evidence batch first.');
    const f=formValues(e.target);
    const {stage,batch_id,input_ids,version,prior}=prepared;
    const manifest={run_id:runId(),tool:f.tool,model:f.model.trim()||'not exposed',
      run_date:f.date,elapsed_seconds:Number(f.seconds),session_ref:f.session.trim(),settings:f.settings.trim()||'not exposed',
      friction:f.friction,stage,purpose:'production',batch_id,input_ids,prompt_version:version,source_pack_version:env.batches.version,raw:f.raw};
    const run=addRun(project,manifest,prior,env);
    save();currentRun=manifest.run_id;e.target.elements.raw.value='';$('response-file').value='';
    if(location.hash==='#review') render();else location.hash='review';
    notice(validated(run,env).batch?'Recorded response passed local validation. Review it against the source.':'Recorded raw response. Open validation errors and correct explicitly.');
  });
  $('run-picker').onchange=e=>{currentRun=e.target.value;renderRun();};
  $('export-reports').onclick=exportAcceptedReports;
  $('backup').onclick=()=>download(filename('backup.json'),pretty({...project,example}),'application/json');
  $('export-csv').onclick=()=>{
    const fields=['complaint_id',...metadata,'primary_cause_code','secondary_cause_codes','return_status','issue_summary','root_cause_status','stated_root_cause','safety_flag','needs_human_review','review_reasons','evidence'];
    download(filename('accepted.csv'),csv([['provenance',...fields],...accepted().map(r=>[modeTitle(),...fields.map(k=>r[k])])]),'text/csv');
  };
  $('eval-csv').onclick=()=>{
    const {rows}=evaluation(project,env);
    download(filename('evaluation.csv'),csv([['run','tool','model','purpose','version','seconds','valid','category matches','return matches','scored','pending','friction'],
      ...rows.map(x=>[x.manifest.session_ref,x.manifest.tool,x.manifest.model,x.manifest.purpose,x.manifest.prompt_version,
        x.manifest.elapsed_seconds,x.valid,x.scores.category,x.scores.return,x.scores.denominator,x.scores.pending,x.manifest.friction])]),'text/csv');
  };
  $('restore').onchange=safe(async e=>{
    const file=e.target.files[0];if (!file) return;
    e.target.value='';
    const next=restore(JSON.parse(await file.text()),env,example);
    if(!confirm('Replace this workspace with the selected backup? Download the current backup first if needed.')) return;
    project=next;save();$('confirm-form').replaceChildren();loadMode();notice('Project backup restored.');
  });
  $('reset').onclick=safe(()=>{
    if(!confirm(`Reset the ${example?'example':'recorded evidence'} workspace? Export a backup first if needed.`)) return;
    storage.removeItem(key());$('confirm-form').replaceChildren();loadMode();notice('Workspace reset.');
  });
}
init().catch(error=>notice(`${error.message} ${portable?'Reopen the standalone file, or try opening it in Chrome.':'Open the standalone build or start the local server and open /app/.'}`));
