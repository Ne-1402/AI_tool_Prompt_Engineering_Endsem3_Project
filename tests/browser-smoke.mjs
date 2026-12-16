// Run against localhost or the standalone file with Playwright available. All responses here are fixtures.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.TEXTILETRACK_PLAYWRIGHT || 'playwright');
const chrome=await chromium.launch({
  headless:true, executablePath:process.env.TEXTILETRACK_CHROME,
  args:['--disable-background-networking','--no-first-run']
});
try {
  const page=await chrome.newPage({viewport:{width:1280,height:900}});
  page.on('dialog',dialog=>dialog.accept());
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const url=process.env.TEXTILETRACK_URL || 'http://127.0.0.1:8000/app/';
  const standalone=url.startsWith('file:');
  if (standalone) await page.context().setOffline(true);
  await page.goto(url);
  const root=page.locator('main');
  const click=name=>root.getByRole('button',{name,exact:true}).click();
  const route=async name=>{
    const link=page.getByRole('navigation').getByRole('link',{name,exact:true});
    await link.click();
    await page.waitForFunction(expected=>document.querySelector('nav [aria-current=page]')?.textContent===expected,name);
  };
  await page.waitForFunction(()=>document.querySelector('#metrics')?.textContent.includes('20Accepted'));
  if (process.env.TEXTILETRACK_SCREENSHOT) await page.screenshot({path:process.env.TEXTILETRACK_SCREENSHOT});
  await route('Complaint library');
  await page.locator('#search').fill('C099');
  await page.locator('#notes summary').click();
  assert.match(await page.locator('#notes p').innerText(),/<script>window.textileTrackExecuted=true<\/script>/);
  assert.equal(await page.locator('#notes script').count(),0);
  assert.equal(await page.evaluate(()=>window.textileTrackExecuted),undefined);
  await route('Batch & import');
  assert.equal(await page.locator('#batch-form [name=purpose]').count(),0);
  assert.deepEqual(await page.locator('[name=stage] option').evaluateAll(options=>options.map(option=>option.value)),
    ['extraction','classification','controlled','repair']);
  await page.locator('[name=ids]').fill('C039');
  await click('Prepare batch');
  await page.locator('#prepared').waitFor({state:'visible'});
  assert.equal(await page.locator('#import-form').isVisible(),false);
  await page.locator('[name=ids]').fill('C002');
  assert.equal(await page.locator('#batch-settings-warning').isVisible(),true);
  await click('Switch to recorded evidence');
  await page.waitForFunction(()=>document.activeElement===document.querySelector('[name=raw]'));
  assert.match(await page.locator('#batch-title').innerText(),/P-C039/);
  assert.equal(await page.locator('#batch-settings-warning').isVisible(),false);
  await click('Paste tool response');
  await page.waitForFunction(()=>document.activeElement===document.querySelector('[name=raw]'));
  await route('Overview');
  assert.match(await page.locator('#metrics').innerText(),/0\s*Accepted/);
  const annotations=JSON.parse(await readFile(new URL('../reference/answers.json',import.meta.url),'utf8'));
  const r=annotations.find(a=>a.record.complaint_id==='C099').record;
  const safety=annotations.find(a=>a.record.safety_flag).record;
  const fill=async (stage,ids)=>{
    await route('Batch & import');
    await page.locator('[name=stage]').selectOption(stage);
    await page.locator('[name=ids]').fill(ids.join(','));
    await click('Prepare batch');
    await page.locator('#prepared').waitFor({state:'visible'});
    const text=await page.locator('#prompt-text').inputValue();
    assert.doesNotMatch(await page.locator('#source-text').inputValue(),/acceptable_alternatives|primary_cause_code/);
    return {schema_version:'1.0',taxonomy_version:'1.0',batch_id:text.match(/Batch ID: ([^\n.]+)/)[1]};
  };
  const ingest=async (raw,session)=>{
    await page.locator('[name=date]').fill('2025-01-01');
    await page.locator('[name=seconds]').fill('1');
    await page.locator('[name=session]').fill(session);
    await page.locator('[name=raw]').fill(typeof raw==='string'?raw:JSON.stringify(raw));
    await click('Save run and validate');
    await page.locator('#run-picker').waitFor({state:'visible'});
  };
  const e=structuredClone(r);
  const {category,secondary,...spans}=e.evidence;
  for(const key of ['primary_cause_code','secondary_cause_codes','return_status']) delete e[key];
  e.evidence={issue:category,...spans};
  const extracted=await fill('extraction',[r.complaint_id]);
  await ingest({...extracted,records:[e]},'TEST extraction');
  assert.match(await page.locator('#run .status').first().innerText(),/passed/);
  await route('Overview');
  assert.match(await page.locator('#metrics').innerText(),/1\s*Extracted/);
  assert.match(await page.locator('#metrics').innerText(),/0\s*Accepted/);
  await click('Prepare classification');
  await page.locator('#prepared').waitFor({state:'visible'});
  assert.match(await page.locator('#batch-title').innerText(),/P-C099 · classification/);
  const classified=extracted;
  assert.match(await page.locator('#prompt-text').inputValue(),/Validated extraction:\s*\[/);
  await ingest('{invalid','TEST classification');
  assert.match(await page.locator('#run').innerText(),/Invalid JSON/);
  await click('Open repair prompt');
  await page.locator('#prepared').waitFor({state:'visible'});
  await click('Paste corrected response');
  await page.waitForFunction(()=>document.activeElement===document.querySelector('#run details[open] textarea'));
  assert.match(await page.locator('#run-picker option:checked').innerText(),/TEST classification/);
  await page.getByLabel('Revised JSON').fill(JSON.stringify({...classified,records:[r]}));
  await page.getByLabel('Correction reason').fill('TEST repair');
  await page.locator('#run label').filter({hasText:'Reviewer initials'}).first().locator('input').fill('QA');
  await click('Save correction');
  await route('Overview');
  assert.match(await page.locator('#metrics').innerText(),/1\s*Pending review/);
  await click('Review classifications');
  await page.locator('#run-picker').waitFor({state:'visible'});
  assert.match(await page.locator('#run-picker option:checked').innerText(),/TEST classification/);
  const accept=async r=>{
    const record=page.locator('#run details').filter({has:page.locator('summary').filter({hasText:new RegExp('^'+r.complaint_id+' ·')})});
    await record.locator('summary').click();
    await record.getByLabel('Reviewer initials').fill('QA');
    if (r.safety_flag) {
      await record.getByRole('button',{name:'Accept this version'}).click();
      assert.match(await page.locator('#notice').innerText(),/safety review/);
      await record.getByRole('checkbox').check();
    }
    await record.getByRole('button',{name:'Accept this version'}).click();
    assert.match(await page.locator('#notice').innerText(),/accepted/);
  };
  await accept(r);
  const controlled=await fill('controlled',[safety.complaint_id]);
  await ingest({...controlled,records:[safety]},'TEST safety');
  await accept(safety);
  const ten=annotations.slice(0,10).map(a=>a.record);
  const tenPack=await fill('controlled',ten.map(r=>r.complaint_id));
  await ingest({...tenPack,records:ten},'TEST ten reviewed complaints');
  await click('Review batch');
  assert.equal(await page.locator('#run details[open] .source').count(),10);
  await page.getByLabel('Batch reviewer initials').fill('QA');
  await click('Accept reviewed batch');
  assert.match(await page.locator('#notice').innerText(),/Confirm that you reviewed every/);
  await page.getByLabel('I reviewed the source and claims for every pending complaint in this batch.').check();
  await click('Accept reviewed batch');
  assert.match(await page.locator('#notice').innerText(),/Accepted 10 complaints/);
  await route('Overview');
  assert.match(await page.locator('#metrics').innerText(),/12\s*Accepted/);
  assert.equal(await page.getByRole('navigation').getByRole('link',{name:'Reports',exact:true}).count(),0);
  await route('Project files');
  const reportsPromise=page.waitForEvent('download');
  await click('Export accepted reports · JSON');
  const exported=JSON.parse(await readFile(await (await reportsPromise).path(),'utf8'));
  assert.equal(exported.reports.length,12);
  assert.equal(exported.approved_external_prose.length,0);
  if (standalone) {
    await route('Evaluation');
    const workbookDownload=page.waitForEvent('download');
    await root.getByRole('link',{name:'Download workbook'}).click();
    const xlsx=await readFile(await (await workbookDownload).path());
    assert.equal(xlsx.subarray(0,2).toString(),'PK');
  }
  await route('Project files');
  const downloadPromise=page.waitForEvent('download');
  await click('Download project JSON');
  const saved=await downloadPromise;
  const backup=await readFile(await saved.path(),'utf8');
  if (process.env.TEXTILETRACK_TEST_BACKUP) await writeFile(process.env.TEXTILETRACK_TEST_BACKUP,backup);
  assert.equal(JSON.parse(backup).runs.length,4);
  assert.ok(JSON.parse(backup).runs.every(r=>r.manifest.purpose==='production'));
  await click('Reset this workspace');
  await page.locator('#restore').setInputFiles({name:'test-backup.json',mimeType:'application/json',buffer:Buffer.from(backup)});
  await page.waitForFunction(()=>document.querySelector('#notice').textContent==='Project backup restored.');
  await route('Overview');
  assert.match(await page.locator('#metrics').innerText(),/12\s*Accepted/);
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  assert.deepEqual(errors,[]);
  console.log('Browser passed: text-safe source, workspace isolation, extraction, repair, review, safety gate, accepted-report export, backup/reset/restore and narrow layout.');
} finally {
  await chrome.close();
}
