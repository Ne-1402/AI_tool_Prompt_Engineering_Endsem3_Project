import {mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
const output=new URL('exports/TextileTrack.html',root);
const files=[
  'data/complaints.json','data/taxonomy.json','data/batches.json',
  'reference/answers.json','evidence/examples/classified.json',
  ...['run','extraction','classification','report'].map(name=>`schemas/${name}.schema.json`),
  ...readdirSync(new URL('prompts/',root)).filter(name=>name.endsWith('.txt')).sort().map(name=>`prompts/${name}`)
];
const resources=Object.fromEntries(files.map(path=>['../'+path,read(path)]));
const attachments={
  'README.md':'text/markdown',
  'docs/evaluation.md':'text/markdown',
  'exports/TextileTrack-draft.pdf':'application/pdf',
  'exports/TextileTrack.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
};
const downloads=Object.fromEntries(Object.entries(attachments).map(([path,type])=>[
  '../'+path,`data:${type};base64,${readFileSync(new URL(path,root)).toString('base64')}`
]));

const html=read('app/index.html');
const cssTag='<link rel="stylesheet" href="style.css">';
const scriptTag=/<script type="module" src="main\.mjs(?:\?v=\d+)?"><\/script>/;
const main=read('app/main.mjs');
const core=read('app/core.mjs').replace(/^export (?=(?:const|function)\b)/gm,'');
const importCore=/^import \{[\s\S]*?\} from '\.\/core\.mjs(?:\?v=\d+)?';\r?\n/;
if (!html.includes(cssTag) || !scriptTag.test(html) || !importCore.test(main) || /^export\b/m.test(core)) {
  throw new Error('Workbench entry points changed. Update the standalone builder before generating the HTML.');
}

// The data includes script-like complaint text. Escape the HTML script delimiter
// without changing the strings the workbench uses for evidence matching.
const data=JSON.stringify({resources,downloads}).replaceAll('<','\\u003c');
const script=`"use strict";\nwindow.textileTrackBuild=${data};\n${core}\n${main.replace(importCore,'')}`;
if (/<\/script/i.test(script)) throw new Error('Inline application code contains a closing script tag.');
const standalone=html
  .replace(cssTag,()=>`<style>\n${read('app/style.css')}\n</style>`)
  .replace(scriptTag,'')
  .replace('</main>',()=>`</main>\n<script>\n${script}\n</script>`);

mkdirSync(new URL('exports/',root),{recursive:true});
writeFileSync(output,standalone);
console.log(`Built ${output.pathname}`);
