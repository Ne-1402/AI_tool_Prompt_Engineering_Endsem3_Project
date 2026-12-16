"""Generate strict portable JSON schemas used directly by the browser."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
taxonomy = json.loads((root/'data/taxonomy.json').read_text())
codes = list(taxonomy['categories'])
text = {'type':'string','minLength':1}
nullable = {'type':['string','null'],'minLength':1}
boolean = {'type':'boolean'}
def obj(properties, extra=False):
    return {'type':'object','required':list(properties),'properties':properties,'additionalProperties':extra}
def arr(items, minimum=0, unique=False):
    return {'type':'array','items':items,'minItems':minimum,'uniqueItems':unique}
def enum(*values):
    return {'enum':list(values)}
metadata = dict(order_id=nullable, mill_id={'enum':[None,'Tapi Mill','Saffron Mill']},
                complaint_date={**nullable,'pattern':r'^\d{4}-\d{2}-\d{2}$'}, product=nullable)
issue_fields = dict(complaint_id={'type':'string','pattern':'^C[0-9]{3}$'}, **metadata,
                    issue_summary=text, root_cause_status=enum('unknown','hypothesis','stated'),
                    stated_root_cause=nullable, safety_flag=boolean, needs_human_review=boolean,
                    review_reasons=arr(text,unique=True))
excerpt_fields = dict(return_status=nullable, order_id=nullable, mill_id=nullable,
                      complaint_date=nullable, product=nullable, root_cause=nullable, safety=nullable)
base = dict(schema_version={'const':'1.0'}, taxonomy_version={'const':'1.0'}, batch_id=text)
def batch(record):
    return obj(dict(**base, records=arr(record,1)))
contracts = {}
contracts['extraction'] = batch(obj(dict(**issue_fields, evidence=obj(dict(issue=text,**excerpt_fields)))))
contracts['classification'] = batch(obj(dict(**issue_fields, primary_cause_code=enum(*codes),
    secondary_cause_codes=arr(enum(*codes),unique=True), return_status=enum('returned','return_requested','no_return','unknown'),
    evidence={'type':'object','additionalProperties':False,'required':['category','secondary',*excerpt_fields],
              'properties':{'category':text,'secondary':{'type':'object','properties':dict.fromkeys(codes,text),'additionalProperties':False},**excerpt_fields}})))
contracts['report'] = obj(dict(**base, records=arr(obj(dict(complaint_id=issue_fields['complaint_id'],
    primary_cause_code=enum(*codes), return_status=contracts['classification']['properties']['records']['items']['properties']['return_status'],
    issue_summary=text, follow_up=text)),1), management_summary=text))
contracts['run'] = obj(dict(run_id=text, tool=enum('ChatGPT','NotebookLM','EXAMPLE fixture'), model=text, run_date={**nullable,'pattern':metadata['complaint_date']['pattern']},
    elapsed_seconds={'type':['number','null'],'minimum':0}, session_ref=text, settings=text, friction={'type':'string'},
    purpose=enum('production','comparison','reliability','v1-v2','v2-v3'),
    stage=enum('extraction','classification','controlled','report'),
    prompt_version=enum('v1','v2','v3'), source_pack_version={'const':'surat-1'}, batch_id=text,
    input_ids=arr(issue_fields['complaint_id'],1,True), raw=text))
for name,schema in contracts.items():
    (root/f'schemas/{name}.schema.json').write_text(json.dumps({'$schema':'https://json-schema.org/draft/2020-12/schema', **schema},indent=2)+'\n')
