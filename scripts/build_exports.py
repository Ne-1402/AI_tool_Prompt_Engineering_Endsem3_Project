"""Regenerate the workbook, draft and structured exports from a validated local backup."""
import argparse
from collections import Counter
import json
from pathlib import Path
import subprocess
import textwrap
from xml.sax.saxutils import escape

import openpyxl
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
import xlsxwriter

ROOT = Path(__file__).resolve().parents[1]
OUTCOMES = ['returned', 'return_requested', 'no_return', 'unknown']
NAVY = '#1E3A8A'
PAPER = '#FAF8F5'
GOLD = '#B45309'
FONT = 'Helvetica Neue'
ACCEPTED_FIELDS = ['complaint_id','primary_cause_code','return_status','mill_id','order_id',
                   'complaint_date','product','secondary_cause_codes','issue_summary','safety_flag',
                   'root_cause_status','stated_root_cause','needs_human_review','review_reasons','evidence']
CAPTURE_HEADERS = {
    'Claim audit': ['Tool','Complaint ID','Run ID','Claim or field','Source excerpt','Confirmed expected or alternate',
                    'Actual claim','Finding','Score','Error type','Correction','Prompt version','Reviewer'],
    'Reliability log': ['Run ID','Attempt','Fresh session?','Conditions or deviations','Unsupported claim count','Error log refs','Evidence path'],
    'Tool comparison': ['Dimension','ChatGPT observed','NotebookLM observed','Verified product fact','Tool','Official URL','Verified date','Evidence / notes'],
    'Error log': ['Error ID','Run ID','Complaint ID','Unsupported claim','Original evidence','Failure type','Impact','Correction','Preventive change'],
    'Timings': ['Matched task scope','Method','Order','Manual reading sec','Manual classification sec','Manual counting sec','Manual reporting sec',
                'Preparation sec','Prompting sec','Verification sec','Correction sec','AI-assisted reporting sec','Notes'],
    'Improvements': ['Comparison','Before run ID','After run ID','Fixed conditions','Before finding','After finding','Observed delta or limitation','Evidence path'],
    'Pivot evidence': ['Evidence path','Performed date','Reviewer','Notes'],
}
HEAD = 5  # zero-based table header row (Excel row 6)

def snapshot(path):
    args=['node',str(ROOT/'scripts/snapshot.mjs')]
    if path:
        args.append(str(path.resolve()))
    return json.loads(subprocess.check_output(args, cwd=ROOT))

def capture_rows(path):
    if not path:
        return {}
    work=openpyxl.load_workbook(path,data_only=True,read_only=True)
    try:
        captured={}
        for name,headers in CAPTURE_HEADERS.items():
            if name not in work:
                continue
            rows=iter(work[name].iter_rows(min_row=HEAD+1,min_col=2,max_col=1+len(headers),values_only=True))
            if list(next(rows,())) != headers:
                raise ValueError(f'Capture sheet layout does not match the expected headings: {name}')
            captured[name]=[list(row) for row in rows if any(v is not None for v in row)]
        return captured
    finally:
        work.close()

def write_workbook(file, d, capture):
    with xlsxwriter.Workbook(file,{'strings_to_formulas':False,'strings_to_urls':False}) as book:
        book.set_calc_mode('auto_except_tables')
        def style(**kw):
            return book.add_format(dict(font_name=FONT,font_size=10,valign='vcenter')|kw)
        plain=style(text_wrap=True)
        number=style(align='right')
        head=style(bold=True,font_color=NAVY,bg_color='#EDF0F7',text_wrap=True,align='center')
        title=style(font_size=14,bold=True,font_color=NAVY,bottom=1,bottom_color='#CED7EA')
        percent=style(num_format='0.0%',align='right')
        prompt=style(italic=True,font_color='#565E6D')
        editable=style(bg_color='#FFF4DF',text_wrap=True)
        link=style(font_color=NAVY,underline=True)
        date_style=style(num_format='yyyy-mm-dd')

        def sheet(name, label, message, headers, rows, widths=None, table=None, edit=False):
            sh=book.add_worksheet(name)
            sh.hide_gridlines(2)
            sh.freeze_panes(HEAD+1,2)
            sh.set_default_row(14)
            sh.set_landscape()
            sh.set_margins(.25,.25,.25,.25)
            sh.fit_to_pages(1,0)
            sh.repeat_rows(0,HEAD)
            sh.set_column(0,0,2)
            sh.write(1,0,'x',prompt)
            sh.write(1,1,label,title)
            for col in range(2,len(headers)+1): sh.write_blank(1,col,None,title)
            sh.write(2,1,name,prompt)
            sh.write(4,1,message,prompt)
            widths=widths or [max(19,min(32,len(h)+4)) for h in headers]
            for i,w in enumerate(widths,1):
                sh.set_column(i,i,w)
            sh.set_row(HEAD,31)
            if table:
                sh.add_table(HEAD,1,HEAD+max(len(rows),1),len(headers),
                    {'name':table,'style':'Table Style Light 9','columns':[{'header':h,'header_format':head} for h in headers]})
            else:
                sh.write_row(HEAD,1,headers,head)
                if rows:
                    sh.autofilter(HEAD,1,HEAD+len(rows),len(headers))
            for i,row in enumerate(rows,HEAD+1):
                lines=1
                for j,value in enumerate(row,1):
                    if isinstance(value,(dict,list)):
                        value=json.dumps(value,ensure_ascii=False,separators=(',',':'))
                    if isinstance(value,str):
                        lines=max(lines,sum(max(1,len(textwrap.wrap(line,max(8,widths[j-1]-2)))) for line in value.splitlines()))
                    sh.write(i,j,value,editable if edit else number if isinstance(value,(int,float)) else plain)
                if lines>1:
                    sh.set_row(i,min(14*lines,220))
            return sh

        counts=sheet('Return summary','Accepted complaint outcomes',
            'Actual workspace only. n.a. indicates no eligible complaints for that share.',
            ['Primary code','Category','Accepted','returned','return_requested','no_return','unknown','Returned / accepted','Decided outcomes','Returned / decided','Secondary issues'],
            [[code,label[0]] for code,label in d['taxonomy']['categories'].items()],
            [14,33,12,12,16,12,12,15,15,15,15])
        all_rows={r['code']:r for r in d['statistics']['table']}
        for i,(code,s) in enumerate(sorted(all_rows.items()),HEAD+1):
            excel=i+1
            counts.write_formula(i,3,f'=COUNTIF(AcceptedRecords[primary_cause_code],B{excel})',number,s['count'])
            for col,status in enumerate(OUTCOMES,4):
                letter=xlsxwriter.utility.xl_col_to_name(col)
                counts.write_formula(i,col,f'=COUNTIFS(AcceptedRecords[primary_cause_code],B{excel},AcceptedRecords[return_status],{letter}$6)',number,s[status])
            counts.write_formula(i,8,f'=IFERROR(E{excel}/D{excel},"n.a.")',percent,s['share'] if s['share'] is not None else 'n.a.')
            counts.write_formula(i,9,f'=E{excel}+G{excel}',number,s['knownDenominator'])
            counts.write_formula(i,10,f'=IFERROR(E{excel}/J{excel},"n.a.")',percent,s['knownShare'] if s['knownShare'] is not None else 'n.a.')
            counts.write_formula(i,11,f'=COUNTIF(AcceptedRecords[secondary_cause_codes],"*"&B{excel}&"*")',number,s['secondary'])
        total_row=HEAD+11
        counts.write(total_row,1,'Accepted total',head)
        for col in (3,4,5,6,7,9,11):
            letter=xlsxwriter.utility.xl_col_to_name(col)
            name={3:'count',4:'returned',5:'return_requested',6:'no_return',7:'unknown',9:'knownDenominator',11:'secondary'}[col]
            counts.write_formula(total_row,col,f'=SUM({letter}7:{letter}16)',number,sum(r[name] for r in all_rows.values()))
        counts.write(total_row+2,1,'Missing accepted metadata',head)
        for j,(field,value) in enumerate(d['statistics']['missing'].items(),total_row+3):
            counts.write(j,1,field,plain)
            counts.write_formula(j,2,f'=COUNTIFS(AcceptedRecords[complaint_id],"C*",AcceptedRecords[{field}],"")',number,value)

        accepted_rows=[]
        for r in d['records']:
            selection=d['selected'][r['complaint_id']]
            accepted_rows.append([*[r[k] for k in ACCEPTED_FIELDS],selection['runId'],selection['version'],selection['reviewer'],selection['safetyReviewed']])
        accepted=sheet('Accepted records','Accepted records and selected versions',
              'This structured table feeds the formula summary and is the source for the native pivot.',
              ACCEPTED_FIELDS+['Selected run','Response version','Reviewer','Safety acknowledged'],accepted_rows,
              [15,14,18,17,14,14,20,20,52,12,15,28,16,36,58,24,15,14,15],table='AcceptedRecords')
        from datetime import date
        for i,r in enumerate(d['records'],HEAD+1):
            if r['complaint_date']:
                accepted.write_datetime(i,6,date.fromisoformat(r['complaint_date']),date_style)
        sheet('Raw complaints','Synthetic source notes','Import only raw notes into either tool. Sample: 100 notes.',
              ['Complaint ID','Complaint note'],[[r['complaint_id'],r['note']] for r in d['notes']],[16,95],table='RawComplaints')
        sheet('Draft reference','Draft synthetic reference · local only','Read against source and confirm or revise before scoring a run. Keep out of both tool sources.',
              ['Complaint ID','Primary','Return status','Acceptable alternatives','Source excerpts','Annotation'],
              [[a['record']['complaint_id'],a['record']['primary_cause_code'],a['record']['return_status'],
                ' '.join(a['acceptable_alternatives']),a['record']['evidence'],a['annotation']] for a in d['audit']],
              [16,14,19,18,75,54])
        sheet('Reference confirmations','Human-confirmed labels','Initials are workflow records. Original draft labels remain separately available.',
              ['Complaint ID','Primary','Return status','Alternatives','Reviewer','Confirmed at'],
              [[id,c['primary'],c['status'],' '.join(c['alternatives']),c['reviewer'],c['at']] for id,c in sorted(d['confirmations'].items())])
        sheet('Imported predictions','Validated original predictions','Only original schema- and evidence-valid rows appear here. Invalid raw responses remain in the project backup.',
              ['Run ID','Purpose','Tool','Version','Stage','Complaint ID','Primary','Return status','Issue summary','Evidence'],
              [[p['run'],p['purpose'],p['tool'],p['version'],p['stage'],p['record']['complaint_id'],p['record'].get('primary_cause_code'),
                p['record'].get('return_status'),p['record']['issue_summary'],p['record'].get('evidence')] for p in d['predictions']],
              [34,17,17,14,17,15,14,19,56,64])
        sheet('Run manifest','All recorded sessions','Seconds are manually observed. The project backup stores original responses and correction history.',
              ['Run ID','Tool','Model','Date','Session','Purpose','Stage','Version','Seconds','Settings','Friction','Source pack','Input IDs','Original passes','Latest passes','Corrections','Initial errors'],
              [[r[k] for k in ('run_id','tool','model','run_date','session_ref','purpose','stage','prompt_version','elapsed_seconds',
                'settings','friction','source_pack_version','input_ids','initial_valid','latest_valid','corrections','initial_errors')] for r in d['runs']])
        score_rows=[[r['manifest']['run_id'],r['manifest']['purpose'],r['manifest']['tool'],r['manifest']['prompt_version'],r['schemaValid'],r['valid'],
            r['scores']['category'] if r['scores']['denominator'] else None,r['scores']['return'] if r['scores']['denominator'] else None,
            r['scores']['denominator'],r['scores']['pending'],r['manifest']['elapsed_seconds']] for r in d['evaluation']['rows']]
        sheet('Evaluation scores','Scores on confirmed cases','Missing or invalid original predictions and unconfirmed labels stay pending.',
              ['Run ID','Purpose','Tool','Prompt','Schema valid','All checks valid','Category correct','Return correct','Scored cases','Pending cases','Seconds'],score_rows)
        groups=d['evaluation']['groups']
        sheet('Run agreement','Within-condition reliability','Agreement uses pairwise comparisons of original valid outputs for the same ID.',
              ['Conditions','Recorded','Schema valid','All checks valid','Category agree','Return agree','Field-pair denominator','Target runs'],
              [[g['key'],g['runs'],g['schemaValid'],g['valid'],g['category'],g['returns'],g['pairs'],10] for g in groups],[65,14,14,17,16,16,20,14])
        sheet('Field changes','Reliability disagreements','Each row compares the same case in two valid original runs.',
              ['Conditions','Complaint ID','Run A','Run B','Category A','Category B','Status A','Status B'],
              [[g['key'],*change] for g in groups for change in g['changes']])

        selection_ids=d['batches']['audit']
        seed_capture={
            'Claim audit': [[tool,id,*([None]*11)] for tool in ('ChatGPT','NotebookLM') for id in selection_ids],
            'Reliability log': [[None,i,*([None]*5)] for i in range(1,11)],
            'Tool comparison': [[s,*([None]*7)] for s in ('Accuracy','Unsupported claims','Schema and evidence compliance','Verification effort',
              'Speed and export friction','Price and free tier','Context and source capacity','Privacy','Integration and manual export')],
            'Improvements': [[s,*([None]*7)] for s in ('v1 → v2 category definitions','v2 → v3 return-state guidance')],
            'Timings': [[None,mode,*([None]*11)] for mode in ('Manual','AI-assisted')],
        }
        for name,headers in CAPTURE_HEADERS.items():
            rows=capture.get(name,seed_capture.get(name,[]))
            sh=sheet(name,name,'Capture actual observations here. Blank evidence fields are pending.',headers,rows,edit=True)
            if name=='Claim audit':
                sh.data_validation(HEAD+1,9,HEAD+1000,9,{'validate':'list','source':['Correct','Partly correct','Wrong','Unverifiable']})
            if name=='Tool comparison':
                for i,row in enumerate(rows,HEAD+1):
                    url=row[5]
                    if isinstance(url,str) and url.startswith('https://'):
                        sh.write_url(i,6,url,link,url)
            if name=='Timings':
                sh.write(HEAD,1+len(headers),'Observed total sec',head)
                for i,row in enumerate(rows,HEAD+1):
                    e=i+1
                    cols=(3,4,5,6) if row[1]=='Manual' else (7,8,9,10,11)
                    observed=[row[c] for c in cols]
                    span=f'E{e}:H{e}' if row[1]=='Manual' else f'I{e}:M{e}'
                    cached=sum(observed) if all(isinstance(v,(int,float)) for v in observed) else ''
                    sh.write_formula(i,1+len(headers),f'=IF(COUNT({span})={len(cols)},SUM({span}),"")',number,cached)
        independent=Counter((r['primary_cause_code'],r['return_status']) for r in d['records'])
        sheet('Pivot reconciliation','Independent grouped counts and native pivot evidence',
              'Python counts are grouped independently. Enter native pivot values in the last manual column.',
              ['Primary','Return status','Independent Python count','Workbook formula count','Native pivot count','Native less formula'],
              [[code,outcome,independent[code,outcome]] for code in sorted(all_rows) for outcome in OUTCOMES],
              [15,21,22,22,23,20])
        recon=book.get_worksheet_by_name('Pivot reconciliation')
        for i,(code,outcome) in enumerate([(c,s) for c in sorted(all_rows) for s in OUTCOMES],HEAD+1):
            src=HEAD+2+sorted(all_rows).index(code)
            letter='EFGH'[OUTCOMES.index(outcome)]
            recon.write_formula(i,4,f"='Return summary'!{letter}{src}",number,independent[code,outcome])
            recon.write_blank(i,5,None,editable)
            recon.write_formula(i,6,f'=IF(COUNT(F{i+1})=0,"",F{i+1}-E{i+1})',number,'')
        sheet('Examples only','SYNTHETIC DEMONSTRATION · reference-based examples',
              'This separate snapshot is forbidden as measured evidence. It does not feed the accepted table.',
              ['Primary','Category','Example count','Returned','Requested','No return','Unknown','Returned share'],
              [[r['code'],r['label'],r['count'],r['returned'],r['return_requested'],r['no_return'],r['unknown'],r['share']]
               for r in d['example']['statistics']['table']],[15,35,16,14,14,14,14,16])
        example_sheet=book.get_worksheet_by_name('Examples only')
        for i,r in enumerate(d['example']['statistics']['table'],HEAD+1):
            if r['share'] is not None:
                example_sheet.write_number(i,8,r['share'],percent)
        sheet('START.HERE','Start here | For your agent (and you)','Keep the experimental capture and project backup together.',
              ['Step','Action'],[
                  ['1. Capture originals','Use the workbench to save raw sessions. Download a Recorded evidence backup after review.'],
                  ['2. Rebuild','Run scripts/build_exports.py --backup BACKUP --capture WORKBOOK --out-dir DEST. Include --capture after editing capture tabs.'],
                  ['3. Create native pivot (pending)','In Excel, click inside AcceptedRecords on Accepted records. Insert PivotTable, choose New Worksheet, confirm table source.'],
                  ['4. Lay out pivot','Put primary_cause_code in Rows, return_status in Columns, and complaint_id in Values. Select Count in Value Field Settings. Exclude blank rows.'],
                  ['5. Refresh and compare','Refresh the pivot after each rebuild or recreate it in the rebuilt workbook. Compare each code/status count to Pivot reconciliation and enter zeros for empty combinations.'],
                  ['6. Record evidence','Enter pivot capture path, date and reviewer in Pivot evidence. Keep the native-pivot workbook separately if rebuilding.'],
                  ['7. Review','Score claim-level audit rows. Match tool conditions and timings. Revise the report only from inspected evidence.'],
              ],[28,100])

def write_pdf(path,d,capture):
    source=json.loads((ROOT/'docs/report-source.json').read_text())
    navy=colors.HexColor(NAVY)
    ink=colors.HexColor('#14171A')
    muted=colors.HexColor('#49546B')
    style={
        'title':ParagraphStyle('title',fontName='Helvetica-Bold',fontSize=31,leading=36,textColor=navy,spaceAfter=9),
        'subtitle':ParagraphStyle('sub',fontName='Helvetica',fontSize=15,leading=21,textColor=ink,spaceAfter=12),
        'small':ParagraphStyle('small',fontName='Helvetica-Bold',fontSize=9,leading=13,textColor=colors.HexColor(GOLD),spaceAfter=8),
        'section':ParagraphStyle('section',fontName='Helvetica-Bold',fontSize=12,leading=16,textColor=navy,spaceBefore=9,spaceAfter=4),
        'body':ParagraphStyle('body',fontName='Helvetica',fontSize=10,leading=15,textColor=ink,spaceAfter=7),
        'note':ParagraphStyle('note',fontName='Helvetica',fontSize=9,leading=13,textColor=muted,spaceAfter=6),
    }
    doc=SimpleDocTemplate(str(path),pagesize=A4,rightMargin=19*mm,leftMargin=19*mm,topMargin=20*mm,bottomMargin=19*mm,
                          title='TextileTrack | Case Study 134 | Draft')
    story=[]
    def para(text,kind='body'):
        story.append(Paragraph(escape(str(text)),style[kind]))
    def blocks(rows):
        for title,body in rows:
            para(title,'section')
            para(body)
    def footer(canvas,doc):
        canvas.setStrokeColor(colors.HexColor('#CBD4E9'))
        canvas.line(19*mm,15*mm,191*mm,15*mm)
        canvas.setFont('Helvetica',8)
        canvas.setFillColor(muted)
        canvas.drawString(19*mm,10*mm,'TEXTILETRACK  /  CASE STUDY 134  /  VARIANT D')
        canvas.drawRightString(191*mm,10*mm,f'{doc.page} / 3')
    para('CASE STUDY 134  /  MANUFACTURING & QUALITY','small')
    para(source['title'],'title')
    para(source['subtitle'],'subtitle')
    para('B.TECH AI AND PROMPT ENGINEERING  /  SEMESTER II  /  DRAFT','small')
    blocks(source['design'])
    para('Evidence boundary','section')
    para('The workbench separates classroom demonstration fixtures from recorded external sessions. This draft requires student review and completion of the manual evidence checklist.')
    story.append(PageBreak())
    para('EXPERIMENT DESIGN','small')
    para('Evaluation protocol','title')
    blocks(source['methods'])
    para('Scoring precedence','section')
    para('Wrong takes precedence for contradictions or inventions. Otherwise score Unverifiable for unsupported substantive claims, Partly correct for omissions, and Correct for complete supported answers. An appropriate unknown is valid.')
    story.append(PageBreak())
    para('RECORDED RESULTS AND LIMITATIONS','small')
    para('Evidence status','title')
    ev=d['evaluation']['rows']
    counts=Counter(r['manifest']['purpose'] for r in ev)
    production=len(d['records'])
    cells=[['Evidence item','Currently recorded'],
           ['Accepted production complaints',f'{production} / 100' if production else 'Pending'],
           ['Human-confirmed audit cases',f"{len(set(d['batches']['audit']) & d['confirmations'].keys())} / 30"],
           ['Matched tool attempts',str(counts['comparison']) if counts['comparison'] else 'Pending'],
           ['Reliability attempts',str(counts['reliability'])+' / 10 target' if counts['reliability'] else 'Pending'],
           ['Improvement attempts',f"v1 to v2: {counts['v1-v2']}; v2 to v3: {counts['v2-v3']}" if counts['v1-v2'] or counts['v2-v3'] else 'Pending'],
           ['Claim-audit entries with scores',str(sum(bool(r[8]) for r in capture.get('Claim audit',[]))) if any(r[8] for r in capture.get('Claim audit',[])) else 'Pending']]
    table=Table(cells,colWidths=[80*mm,89*mm],hAlign='LEFT')
    table.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),navy),('TEXTCOLOR',(0,0),(-1,0),colors.white),
        ('FONTNAME',(0,0),(-1,0),'Helvetica-Bold'),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.HexColor(PAPER),colors.white]),
        ('BOTTOMPADDING',(0,0),(-1,-1),5),('TOPPADDING',(0,0),(-1,-1),5)]))
    story.extend([table,Spacer(1,8)])
    if production:
        ranked=d['statistics']['table']
        top_returns=ranked[0]['returned']
        returns=', '.join(r['code'] for r in ranked if r['returned']==top_returns) if top_returns else 'none'
        top_count=max(r['count'] for r in ranked)
        frequency=', '.join(r['code'] for r in ranked if r['count']==top_count)
        para(f'Synthetic accepted sample: most frequent {frequency} ({top_count} each). Confirmed-return leaders: {returns} ({top_returns} each). See the workbook for requested and unknown outcomes.','note')
    if ev:
        metrics=[]
        for purpose,label in [('comparison','Matched tool attempts'),('v1-v2','v1 to v2'),('v2-v3','v2 to v3')]:
            attempts=[r for r in ev if r['manifest']['purpose']==purpose]
            for tool in sorted({r['manifest']['tool'] for r in attempts}):
                for version in sorted({r['manifest']['prompt_version'] for r in attempts if r['manifest']['tool']==tool}):
                    a=[r for r in attempts if r['manifest']['tool']==tool and r['manifest']['prompt_version']==version]
                    n=sum(r['scores']['denominator'] for r in a)
                    if n:
                        metrics.append(f"{label}, {tool} {version}: category {sum(r['scores']['category'] for r in a)}/{n}, return {sum(r['scores']['return'] for r in a)}/{n}.")
        groups=[g for g in d['evaluation']['groups'] if g['pairs']]
        if len(groups)==1:
            g=groups[0]
            metrics.append(f"Reliability: {g['valid']}/{g['runs']} valid attempts, category agreement {g['category']}/{g['pairs']}, return agreement {g['returns']}/{g['pairs']}.")
        para(' '.join(metrics[:3]) if metrics else 'Confirmed-label accuracy and matched-condition agreement are pending. See the workbook for original-run scores and verification.','note')
    else:
        para('Measured accuracy, reliability, timings and improvement effects remain pending. Synthetic examples are excluded. The native pivot and evidence capture remain student activities.','note')
    blocks(source['limitations'])
    doc.build(story,onFirstPage=footer,onLaterPages=footer)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--backup',type=Path,help='Recorded evidence JSON backup (example backups are rejected)')
    p.add_argument('--capture',type=Path,help='Edited workbook whose manual capture tabs should carry forward')
    p.add_argument('--out-dir',type=Path,default=ROOT/'exports')
    args=p.parse_args()
    d=snapshot(args.backup)
    capture=capture_rows(args.capture)
    out=args.out_dir
    out.mkdir(parents=True,exist_ok=True)
    write_workbook(out/'TextileTrack.xlsx',d,capture)
    write_pdf(out/'TextileTrack-draft.pdf',d,capture)
    for path, data in [(out/'accepted-reports.json',dict(example=False,statistics=d['statistics'],reports=d['reports'],approved_external_prose=d['reviewedProse'])),
                       (out/'EXAMPLE-reports.json',dict(example=True,provenance='SYNTHETIC DEMONSTRATION. Draft reference-derived.',**{k:d['example'][k] for k in ('statistics','reports')}))]:
        path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    sample=d['example']['statistics']
    lines=['TEXTILETRACK · SYNTHETIC DEMONSTRATION',
           'This ranked example uses draft reference annotations. It represents no external AI run.',
           f"Accepted example records: {sample['total']} of 100 synthetic complaints", '',
           'Ordered by confirmed returns, then frequency, then cause code.']
    for row in sample['table']:
        share=f"{row['share']:.1%}" if row['share'] is not None else 'n.a.'
        lines.append(f"{row['code']} {row['label']} | {row['returned']} returned / {row['count']} accepted ({share})"
                     f" | {row['return_requested']} requested | {row['unknown']} unknown")
    (out/'EXAMPLE-ranked-summary.txt').write_text('\n'.join(lines)+'\n')
    print(f'Wrote workbook, draft PDF and structured reports to {out}')

if __name__=='__main__':
    main()
