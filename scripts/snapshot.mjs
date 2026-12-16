import {readFileSync} from 'node:fs';
import {emptyProject,evaluation,reportsFor,restore,selectedRecords,stats,validated} from '../app/core.mjs';

const read=rel=>JSON.parse(readFileSync(new URL(rel,import.meta.url),'utf8'));
const schemas=Object.fromEntries(['run','extraction','classification','report'].map(x=>[x,read(`../schemas/${x}.schema.json`)]));
const env={schemas,notes:read('../data/complaints.json'),batches:read('../data/batches.json'),taxonomy:read('../data/taxonomy.json')};
const path=process.argv[2];
const project=path?restore(JSON.parse(readFileSync(path,'utf8')),env):emptyProject();
const records=selectedRecords(project,env);
const fixture=read('../evidence/examples/classified.json').records;
const audit=read('../reference/answers.json');
const reports=new Map(project.reports.map(d=>[d.runId,d]));
const activeIndex=new Map(records.map(r=>[r.complaint_id,r]));
const reviewedProse=[];
for (const decision of reports.values()) {
  const run=project.runs.find(r=>r.manifest.run_id===decision.runId);
  if (run.prior.every(r=>JSON.stringify(activeIndex.get(r.complaint_id))===JSON.stringify(r))) {
    reviewedProse.push({approval:decision,draft:validated(run,env,decision.version).batch});
  }
}
const predictions=project.runs.flatMap(run=>{
  const v=validated(run,env,0);
  return (v.batch?.records??[]).map(record=>({run:run.manifest.run_id,purpose:run.manifest.purpose,
    tool:run.manifest.tool,version:run.manifest.prompt_version,stage:run.manifest.stage,record}));
});
const runs=project.runs.map(run=>{
  const {raw,...manifest}=run.manifest;
  const initial=validated(run,env,0), latest=validated(run,env);
  return {...manifest,initial_valid:!!initial.batch,latest_valid:!!latest.batch,
    initial_errors:initial.errors,corrections:run.corrections.length};
});
process.stdout.write(JSON.stringify({records,selected:Object.fromEntries(project.decisions.map(d=>[d.id,d])),
  confirmations:project.confirmations,notes:env.notes,batches:env.batches,taxonomy:env.taxonomy,audit,runs,predictions,
  evaluation:evaluation(project,env),statistics:stats(records,env.taxonomy.categories),reports:reportsFor(records,env.notes),reviewedProse,
  example:{records:fixture,statistics:stats(fixture,env.taxonomy.categories),reports:reportsFor(fixture,env.notes)}}));
