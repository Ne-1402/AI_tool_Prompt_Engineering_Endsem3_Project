export const metadata = ['order_id','mill_id','complaint_date','product'];
export const outcomes = ['returned','return_requested','no_return','unknown'];
export const safetyPattern = /\b(irritat\w*|rash|injur\w*|burn\w*|glass\s+fragment\w*|metal\s+fragment\w*|unknown\s+powder|mildew|hazard\w*)\b/i;
const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
export const sortedIds = ids => [...ids].sort();
export const isFinal = stage => ['classification','controlled'].includes(stage);
export const emptyProject = (example=false) => ({example,version:1,source_pack_version:'surat-1',runs:[],decisions:[],reports:[],confirmations:{}});

function matchesType(value,type) {
  return type === 'null' ? value === null : type === 'object' ? isObject(value) :
    type === 'array' ? Array.isArray(value) : type === 'number' ? Number.isFinite(value) : typeof value === type;
}

// The local contracts use this subset of JSON Schema. Unknown schema keywords fail closed.
export function schemaErrors(value,schema,path='$') {
  const known = new Set(['$schema','type','const','enum','minLength','minimum','pattern','required','properties','additionalProperties','items','minItems','uniqueItems']);
  for (const key of Object.keys(schema)) if (!known.has(key)) throw new Error(`Unsupported schema keyword ${key}`);
  const errors = [];
  const add = message => errors.push(`${path}: ${message}`);
  if ('const' in schema && value !== schema.const) add(`expected ${schema.const}`);
  if (schema.enum && !schema.enum.includes(value)) add(`allowed values: ${schema.enum.map(x=>JSON.stringify(x)).join(', ')}`);
  if (schema.type && ![schema.type].flat().some(t=>matchesType(value,t))) {
    add(`expected ${schema.type}`);
    return errors;
  }
  if (typeof value === 'string') {
    if (schema.minLength && value.trim().length < schema.minLength) add('text is required');
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) add(`must match ${schema.pattern}`);
  }
  if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) add(`minimum ${schema.minimum}`);
  if (Array.isArray(value)) {
    if (value.length < schema.minItems) add(`at least ${schema.minItems} item(s) required`);
    if (schema.uniqueItems && new Set(value.map(x=>JSON.stringify(x))).size < value.length) add('duplicate values');
    if (schema.items) value.forEach((item,i)=>errors.push(...schemaErrors(item,schema.items,`${path}[${i}]`)));
  }
  if (isObject(value)) {
    for (const key of schema.required ?? []) if (!Object.hasOwn(value,key)) add(`missing ${key}`);
    for (const key of Object.keys(value)) {
      if (Object.hasOwn(schema.properties ?? {},key)) errors.push(...schemaErrors(value[key],schema.properties[key],`${path}.${key}`));
      else if (schema.additionalProperties === false) add(`unexpected field ${key}`);
    }
  }
  return errors;
}

export function sourcePack(notes,ids,batchId) {
  const indexed = new Map(notes.map(n=>[n.complaint_id,n.note]));
  return [`TextileTrack | surat-1 | ${batchId}`, ...ids.map(id=>`${id}\n${indexed.get(id)}`)].join('\n\n');
}

export function validateResponse(raw,manifest,env,prior=[]) {
  const errors=[], warnings={};
  let batch;
  try { batch=JSON.parse(raw); }
  catch (error) { return {schemaValid:false,errors:[`Invalid JSON: ${error.message}. Paste the full JSON object without Markdown fences.`],warnings,batch:null}; }
  const stage=manifest.stage;
  errors.push(...schemaErrors(batch,env.schemas[isFinal(stage)?'classification':stage]));
  if (errors.length) return {schemaValid:false,errors,warnings,batch:null};
  if (batch.batch_id!==manifest.batch_id) errors.push(`batch_id must be ${manifest.batch_id}`);
  const expected=new Set(manifest.input_ids), seen=new Set();
  const noteIndex=new Map(env.notes.map(n=>[n.complaint_id,n.note]));
  const priorIndex=new Map(prior.map(r=>[r.complaint_id,r]));
  for (const r of batch.records) {
    const id=r.complaint_id;
    const fail=message=>errors.push(`${id}: ${message}`);
    if (seen.has(id)) fail('duplicate complaint ID');
    seen.add(id);
    if (!expected.has(id) || !noteIndex.has(id)) { fail('unexpected complaint ID'); continue; }
    if (stage==='report') {
      const accepted=priorIndex.get(id);
      if (!accepted || ['primary_cause_code','return_status','issue_summary'].some(k=>accepted[k]!==r[k])) {
        fail('report must reproduce the accepted category, return status and issue summary verbatim');
      }
      continue;
    }
    const e=r.evidence, note=noteIndex.get(id);
    for (const [field,value] of Object.entries(e)) {
      for(const span of isObject(value)?Object.values(value):[value]) {
        if (span!==null && !note.includes(span)) fail(`evidence.${field} must quote the exact source for this ID`);
      }
    }
    for (const field of metadata) {
      if (r[field]===null ? e[field]!==null : !e[field]?.includes(r[field])) fail(`${field} must appear in its evidence, or both must be null`);
    }
    if (r.complaint_date && (!Number.isFinite(Date.parse(r.complaint_date)) ||
        new Date(r.complaint_date).toISOString().slice(0,10)!==r.complaint_date)) fail('complaint_date is not a calendar date');
    if (r.root_cause_status==='unknown') {
      if (r.stated_root_cause!==null || e.root_cause!==null) fail('unknown root cause needs null text and evidence');
    } else {
      if (!r.stated_root_cause || !e.root_cause) fail('a stated cause or hypothesis needs source evidence');
      if (!r.needs_human_review) fail('a stated cause or hypothesis requires review');
    }
    if (r.needs_human_review !== (r.review_reasons.length>0)) fail('review flag and reasons must agree');
    if (r.safety_flag && (!r.needs_human_review || !e.safety)) fail('flagged safety concerns require evidence and review');
    if (!r.safety_flag && e.safety !== null) fail('safety evidence requires a safety flag');
    if (!r.safety_flag && safetyPattern.test(note)) warnings[id]='Local safety terms detected. Confirm in source and acknowledge safety review before acceptance.';
    if (isFinal(stage)) {
      if ((r.return_status==='unknown') !== (e.return_status===null)) fail('known return status needs a quote and unknown needs null');
      if (r.secondary_cause_codes.includes(r.primary_cause_code)) fail('secondary includes the primary code');
      if (!same(sortedIds(Object.keys(e.secondary)),sortedIds(r.secondary_cause_codes))) fail('each secondary code needs its own exact quote');
    }
    if (stage==='classification') {
      const extracted=priorIndex.get(id);
      if (!extracted) fail('validated extraction required');
      else if (metadata.some(k=>r[k]!==extracted[k])) fail('metadata conflicts with extraction. Correct the extraction first.');
    }
  }
  for (const id of expected) if (!seen.has(id)) errors.push(`${id}: expected record missing`);
  return {schemaValid:true,batch:errors.length?null:batch,errors,warnings};
}

export function recordVersion(run,version) {
  return version===0 ? run.manifest.raw : run.corrections[version-1]?.after;
}

export function validated(run,env,version=run.corrections.length) {
  return validateResponse(recordVersion(run,version),run.manifest,env,run.prior);
}

export function addRun(project,manifest,prior,env) {
  const errors=schemaErrors(manifest,env.schemas.run);
  if ((manifest.tool==='EXAMPLE fixture') !== project.example) errors.push('Example fixtures and recorded evidence must use separate workspaces.');
  if (!project.example && (!manifest.run_date || !Number.isFinite(Date.parse(manifest.run_date)) ||
      new Date(manifest.run_date).toISOString().slice(0,10)!==manifest.run_date || !Number.isFinite(manifest.elapsed_seconds))) {
    errors.push('A real calendar date and observed elapsed seconds are required.');
  }
  const known=new Set(env.notes.map(n=>n.complaint_id));
  if (!Array.isArray(manifest.input_ids) || manifest.input_ids.some(id=>!known.has(id))) errors.push('Manifest contains unknown complaint IDs.');
  if (project.runs.some(r=>r.manifest.run_id===manifest.run_id)) errors.push('Run ID already exists.');
  if (project.runs.some(r=>['stage','tool','purpose','prompt_version','batch_id'].every(k=>r.manifest[k]===manifest[k]) &&
    same(sortedIds(r.manifest.input_ids),sortedIds(manifest.input_ids ?? [])) && r.manifest.raw===manifest.raw &&
    (manifest.purpose==='production' || (r.manifest.run_date===manifest.run_date && r.manifest.session_ref===manifest.session_ref)))) errors.push('Identical import already recorded. For separate identical runs record distinct run observations or see the evaluation guide.');
  if (!errors.length && project.runs.some(r=>manifest.purpose!=='production' && ['tool','purpose','run_date','session_ref'].every(k=>r.manifest[k]===manifest[k]))) errors.push('This experiment session is already recorded. Use a distinct session reference for a separate attempt.');
  if (!errors.length && manifest.purpose!=='production') {
    if (manifest.stage!=='controlled') errors.push('Experiments use the controlled stage.');
    const fixed=manifest.purpose==='reliability'?env.batches.reliability:env.batches.audit;
    if (!same(manifest.input_ids,fixed)) errors.push('Use the canonical fixed batch and source order for this experiment.');
    if (manifest.purpose==='v1-v2' && !['v1','v2'].includes(manifest.prompt_version) ||
        manifest.purpose==='v2-v3' && !['v2','v3'].includes(manifest.prompt_version)) errors.push('Prompt version does not belong to this comparison.');
  }
  if (!errors.length && ['classification','report'].includes(manifest.stage)) {
    if (!Array.isArray(prior) || prior.length!==manifest.input_ids.length ||
        !manifest.input_ids.every(id=>prior.some(r=>r.complaint_id===id))) errors.push('Complete validated prior-stage snapshot required.');
  }
  if (errors.length) throw new Error(errors.join('\n'));
  const run={manifest,prior,corrections:[]};
  project.runs.push(run);
  return run;
}

export function correct(run,after,reason,reviewer,at=new Date().toISOString()) {
  if (![after,reason,reviewer].every(x=>typeof x==='string' && x.trim())) throw new Error('Correction text, reason and initials are required.');
  const before=recordVersion(run,run.corrections.length);
  if (before===after) throw new Error('Correction text matches the active response.');
  run.corrections.push({before,after,reason,reviewer,at});
}

export function decide(project,run,id,decision,reviewer,safetyReviewed,env,at=new Date().toISOString(),version=run.corrections.length) {
  if (run.manifest.purpose!=='production' || !isFinal(run.manifest.stage)) throw new Error('Only production classifications can enter accepted totals.');
  if (typeof reviewer!=='string' || !reviewer.trim() || !['accepted','rejected','review'].includes(decision)) throw new Error('Decision and reviewer initials required.');
  const v=validated(run,env,version), record=v.batch?.records.find(r=>r.complaint_id===id);
  if (!record) throw new Error('Validate the complete batch before review.');
  if (decision==='accepted' && (record.safety_flag || v.warnings[id]) && safetyReviewed!==true) throw new Error('Acknowledge the additional safety review before acceptance.');
  project.decisions.push({runId:run.manifest.run_id,id,decision,reviewer:reviewer.trim(),safetyReviewed:!!safetyReviewed,at,version});
}

export function pendingBatchRecords(project,records) {
  const decided=new Set(project.decisions.map(d=>d.id));
  return records.filter(r=>!decided.has(r.complaint_id));
}

export function acceptBatch(project,run,reviewer,safetyReviewedIds,env,at=new Date().toISOString()) {
  if (run.manifest.purpose!=='production' || !isFinal(run.manifest.stage)) throw new Error('Only production classifications can enter accepted totals.');
  if (typeof reviewer!=='string' || !reviewer.trim()) throw new Error('Reviewer initials required.');
  const version=run.corrections.length, result=validated(run,env,version);
  if (!result.batch) throw new Error('Validate the complete batch before review.');
  const records=pendingBatchRecords(project,result.batch.records);
  const safety=new Set(safetyReviewedIds);
  const missing=records.filter(r=>(r.safety_flag || result.warnings[r.complaint_id]) && !safety.has(r.complaint_id));
  if (missing.length) throw new Error(`Acknowledge the additional safety review for ${missing.map(r=>r.complaint_id).join(', ')} before accepting the batch.`);
  project.decisions.push(...records.map(r=>({
    runId:run.manifest.run_id,id:r.complaint_id,decision:'accepted',reviewer:reviewer.trim(),
    safetyReviewed:safety.has(r.complaint_id),at,version
  })));
  return records.length;
}

export function acceptReport(project,run,reviewer,env,at=new Date().toISOString(),version=run.corrections.length) {
  if (typeof reviewer!=='string' || !reviewer.trim() || run.manifest.stage!=='report' || !validated(run,env,version).batch) throw new Error('Valid report and reviewer initials required.');
  project.reports.push({runId:run.manifest.run_id,reviewer:reviewer.trim(),at,version});
}

export function selectedRecords(project,env) {
  const decisions=new Map(project.decisions.map(d=>[d.id,d]));
  const runs=new Map(project.runs.map(r=>[r.manifest.run_id,r]));
  const cache=new Map();
  return [...decisions.values()].flatMap(d=>{
    if (d.decision!=='accepted') return [];
    const run=runs.get(d.runId);
    if (!run) return [];
    const key=d.runId+':'+d.version;
    if (!cache.has(key)) cache.set(key,validated(run,env,d.version).batch);
    const r=cache.get(key)?.records.find(x=>x.complaint_id===d.id);
    return r?[r]:[];
  }).sort((a,b)=>a.complaint_id.localeCompare(b.complaint_id));
}

export function previousRecords(project,stage,ids,env) {
  if (stage==='report') return selectedRecords(project,env).filter(r=>ids.includes(r.complaint_id));
  if (stage!=='classification') return [];
  const extracted=new Map();
  for (const run of project.runs.filter(r=>r.manifest.stage==='extraction')) {
    for (const r of validated(run,env).batch?.records ?? []) extracted.set(r.complaint_id,r);
  }
  return ids.flatMap(id=>extracted.has(id)?[extracted.get(id)]:[]);
}

export function stats(records,categories) {
  const table=Object.entries(categories).map(([code,[label]])=>({code,label,count:0,returned:0,return_requested:0,no_return:0,unknown:0,secondary:0}));
  const indexed=new Map(table.map(row=>[row.code,row]));
  const seen=new Set();
  const missing=Object.fromEntries(metadata.map(k=>[k,0]));
  for (const r of records) {
    if (seen.has(r.complaint_id)) continue;
    seen.add(r.complaint_id);
    const row=indexed.get(r.primary_cause_code);
    row.count++;
    row[r.return_status]++;
    for (const c of r.secondary_cause_codes) indexed.get(c).secondary++;
    for (const k of metadata) if (r[k]===null) missing[k]++;
  }
  for (const row of table) {
    row.share=row.count?row.returned/row.count:null;
    row.knownDenominator=row.returned+row.no_return;
    row.knownShare=row.knownDenominator?row.returned/row.knownDenominator:null;
  }
  return {total:seen.size,missing,table:table.sort((a,b)=>b.returned-a.returned || b.count-a.count || a.code.localeCompare(b.code))};
}

export function reportsFor(records,notes=[]) {
  const sources=new Map(notes.map(n=>[n.complaint_id,n.note]));
  return records.map(r=>({
    complaint_id:r.complaint_id, primary_cause_code:r.primary_cause_code, return_status:r.return_status,
    issue_summary:r.issue_summary, metadata:Object.fromEntries(metadata.map(k=>[k,r[k]])),
    root_cause_status:r.root_cause_status, stated_root_cause:r.stated_root_cause, safety_flag:r.safety_flag,
    evidence:r.evidence, review_reasons:r.review_reasons,
    local_safety_warning:!r.safety_flag && safetyPattern.test(sources.get(r.complaint_id)??''),
    follow_up:r.safety_flag || safetyPattern.test(sources.get(r.complaint_id)??'')?'Route to the designated safety reviewer and preserve the reported observations.':'Verify status with the complaint owner if further action is needed.'
  }));
}

export function restore(input,env,fromExample=false) {
  if (!isObject(input) || input.version!==1 || input.source_pack_version!==env.batches.version ||
    (input.example===true)!==fromExample || !['runs','decisions','reports'].every(k=>Array.isArray(input[k])) || !isObject(input.confirmations)) {
    throw new Error('Invalid backup version, project structure, or evidence mode.');
  }
  const project=emptyProject(fromExample);
  const upstream=new Map();
  for (const item of input.runs) {
    const run=addRun(project,item.manifest,item.prior,env);
    for(const r of run.prior) {
      const key=JSON.stringify(r);
      const stage=run.manifest.stage==='report'?'final':'extraction';
      if (!upstream.get(stage)?.has(key)) throw new Error('Backup contains a prior-stage record without a matching earlier run version.');
    }
    for (const c of item.corrections) {
      if (c.before!==recordVersion(run,run.corrections.length)) throw new Error('Correction history is inconsistent.');
      correct(run,c.after,c.reason,c.reviewer,c.at);
    }
    const key=isFinal(run.manifest.stage)?'final':run.manifest.stage;
    if (!upstream.has(key)) upstream.set(key,new Set());
    for(let i=0;i<=run.corrections.length;i++) {
      for(const r of validated(run,env,i).batch?.records ?? []) upstream.get(key).add(JSON.stringify(r));
    }
  }
  const getRun=id=>{
    const run=project.runs.find(r=>r.manifest.run_id===id);
    if (!run) throw new Error('Backup points to a missing run.');
    return run;
  };
  for (const d of input.decisions) decide(project,getRun(d.runId),d.id,d.decision,d.reviewer,d.safetyReviewed,env,d.at,d.version);
  for (const d of input.reports) acceptReport(project,getRun(d.runId),d.reviewer,env,d.at,d.version);
  for (const [id,c] of Object.entries(input.confirmations)) confirmReference(project,id,c,c?.reviewer,env,c?.at);
  return project;
}

export function confirmReference(project,id,c,reviewer,env,at=new Date().toISOString()) {
  const codes=Object.keys(env.taxonomy.categories);
  if (!env.notes.some(n=>n.complaint_id===id) || !codes.includes(c?.primary) || !outcomes.includes(c?.status) ||
      !Array.isArray(c?.alternatives) || c.alternatives.some(x=>!codes.includes(x) || x===c.primary) ||
      typeof reviewer!=='string' || !reviewer.trim()) throw new Error('Valid human-confirmed labels and reviewer initials required.');
  project.confirmations[id]={primary:c.primary,status:c.status,alternatives:[...new Set(c.alternatives)],reviewer:reviewer.trim(),at};
}

export function evaluation(project,env) {
  const rows=project.runs.filter(r=>r.manifest.purpose!=='production').map(run=>{
    const {manifest:m}=run;
    const v=validated(run,env,0);
    const scores={category:0,return:0,denominator:0,pending:m.input_ids.length};
    for (const r of v.batch?.records ?? []) {
      const expected=project.confirmations[r.complaint_id];
      if (!expected) continue;
      scores.denominator++;
      scores.pending--;
      scores.category+=Number([expected.primary,...expected.alternatives].includes(r.primary_cause_code));
      scores.return+=Number(expected.status===r.return_status);
    }
    return {manifest:m,schemaValid:v.schemaValid,valid:!!v.batch,records:v.batch?.records ?? [],scores,errors:v.errors};
  });
  const groups=new Map();
  for (const row of rows.filter(r=>r.manifest.purpose==='reliability')) {
    const m=row.manifest, key=[m.tool,m.model,m.prompt_version,m.settings,m.batch_id].join(' · ');
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  return {rows,groups:[...groups].map(([key,group])=>{
    let category=0,returns=0,pairs=0;
    const changes=[];
    const valid=group.filter(r=>r.valid);
    for (let i=0;i<valid.length;i++) for(let j=i+1;j<valid.length;j++) {
      const others=new Map(valid[j].records.map(r=>[r.complaint_id,r]));
      for (const r of valid[i].records) {
        const other=others.get(r.complaint_id);
        if (!other) continue;
        const cat=r.primary_cause_code===other.primary_cause_code, ret=r.return_status===other.return_status;
        pairs++; category+=Number(cat); returns+=Number(ret);
        if(!cat || !ret) changes.push([r.complaint_id,valid[i].manifest.run_id,valid[j].manifest.run_id,r.primary_cause_code,other.primary_cause_code,r.return_status,other.return_status]);
      }
    }
    return {key,runs:group.length,schemaValid:group.filter(r=>r.schemaValid).length,valid:valid.length,category,returns,pairs,changes};
  })};
}

export function csv(rows) {
  return rows.map(row=>row.map(v=>{
    let value=v==null?'':typeof v==='object'?JSON.stringify(v):String(v);
    if (/^[\s\uFEFF]*[=+@-]/.test(value) || /^[\t\r\n]/.test(value)) value="'"+value;
    return '"'+value.replaceAll('"','""')+'"';
  }).join(',')).join('\r\n')+'\r\n';
}
