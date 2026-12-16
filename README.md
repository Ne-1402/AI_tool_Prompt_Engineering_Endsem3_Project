# TextileTrack

Local, manual AI workbench for Case Study 134, Variant D. It addresses a 100-note synthetic complaint sample for two fictional Surat mills. The case scenario describes approximately 250 complaints per month.

## Start

For the simplest setup, open [exports/TextileTrack.html](exports/TextileTrack.html) in Chrome or another modern browser. It works directly from disk and includes the workbench, source notes, prompts, workbook and draft PDF. Use **Project files → Restore backup for this workspace** to bring over evidence from the localhost version. Browser storage can change when you move or rename the standalone file, so download a backup before replacing it.

To rebuild the standalone file after editing the app or rebuilding the submission artifacts, run `node scripts/build_standalone.mjs` from the project folder.

For development, serve the source app with Python 3. Run from the project folder:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [TextileTrack on localhost](http://127.0.0.1:8000/app/). A loopback address keeps the server on your computer. Keep the terminal running while you work. Stop it with Ctrl+C.

## Record a run

1. Explore the starting **Synthetic demonstration** workspace. It has 20 reviewed fixture records for learning the controls. Select **Open recorded evidence** for your actual sessions.
2. Pick the IDs in **Batch & import**. Extraction defaults to the first ten notes. New batches use Production workflow. Prepare a batch and copy the source and prompt, or download the plain-text pack. The source notes contain synthetic text only.
3. In ChatGPT, paste the source and prompt into one chat message. In NotebookLM, add the notes as a text source and paste the prompt into the notebook chat. Return to the prepared batch and click **Paste tool response** to paste the complete reply into **Original response**. If you are in Synthetic demonstration, click **Switch to recorded evidence** at the top of the prepared batch to enable import for the batch. Enter the run details and save. The app never sends your data to either tool.
4. Inspect **Review queue**. Complete extraction first for all IDs in a classification batch. Build Classification to include the validated upstream snapshot. Controlled extraction + classification is available for experiments and production. An invalid run retains its raw response and errors. Use **Open repair prompt** and then **Paste corrected response** to return to the original run's **Revised JSON** field. You can also correct the JSON directly in Review queue.
5. Review a production classification against the notes and choose Accept, Keep in review or Reject. For a batch, **Review batch** expands the pending records. Check each source and the claims, acknowledge any safety concerns on the affected records, then enter initials and select **Accept reviewed batch**. The batch action preserves complaints that already have an individual decision. Each acceptance selects a specific run and response version. To reconsider a selection, review the new version individually.
6. Use **Overview** to see extracted, classified, pending and accepted counts, and the ranked return table. **Prepare classification** uses your saved extractions for up to ten ready complaints. The results update as you accept production classifications. **Project files** contains the accepted-record CSV, structured report JSON and project backup.

## Regenerate deliverables

Use Node.js 20+ and Python 3.11+ for artifact generation. The static app remains usable independently. The workbook writer is portable XlsxWriter, so the project can rebuild without a Codex runtime. The workbook includes an independent Python check and instructions for a native pivot in Excel.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python scripts/build_exports.py
```

To generate new materials from recorded evidence, download a JSON backup in the Recorded evidence workspace. If you have edited the workbook’s capture tabs, include that workbook with `--capture` so your manual observations carry forward.

```sh
python scripts/build_exports.py \
  --backup evidence/actual/textiletrack-actual-backup.json \
  --capture exports/TextileTrack.xlsx \
  --out-dir exports/recorded
```

When you have no edited capture sheet, omit `--capture`. Rebuild after recording or reviewing new results. Create or refresh your native pivot against the rebuilt AcceptedRecords table and record its evidence. Preserve a separate native-pivot workbook if rebuilding. Edit the PDF prose in `docs/report-source.json`. The script populates evidence counts and some measured fields from the backup and capture sheets, and the editable workbook holds the detailed findings. Review and complete the experiment conclusions before submitting. Use the same reports export to produce at least 20 reports after reviewing at least 20 actual production responses from the external tools.

The committed sample can be reproduced using `python3 scripts/generate_data.py`. Taxonomy and contracts are built from `data/taxonomy.json` and `scripts/generate_contracts.py`. Rebuild the prompt files with `python3 scripts/generate_prompts.py`. Generated fixture files and draft annotations are overwritten when rebuilding the sample, so keep revised labels in recorded confirmations or your own archive.

## Checks

```sh
node --test tests/core.test.mjs
```

Run from the project folder to avoid missing static paths. If clipboard permission is restricted, select the text or download the pack. If import fails due to fences, missing IDs or quote mismatch, keep the original and save the corrected content with a reason. Chrome and other modern browsers keep storage under the exact localhost origin and port. Switching ports or profiles can show a fresh workspace. Restore from Project files to recover it. Stop serving the folder when finished.

## Requirement-to-file mapping

- Problem canvas, scope and responsible AI. [Problem canvas](docs/problem-canvas.md) and [Responsible AI](docs/responsible-ai.md).
- Workflow and human gates. [Workflow notes](docs/workflow.md), [Draw.io](docs/TextileTrack-workflow.drawio), [Mermaid](docs/workflow.mmd) and [Rendered workflow](docs/workflow.html).
- Dataset and fixed batches. [CSV](data/complaints.csv), [JSON](data/complaints.json), [batch IDs](data/batches.json), [all notes](data/source-all.txt), [audit source](data/source-audit.txt) and [reliability source](data/source-reliability.txt).
- Taxonomy, schemas and prompts. [Taxonomy](data/taxonomy.json), [schema files](schemas/) and [versioned templates](prompts/README.md).
- Draft reference annotations. [Readable annotations](reference/ANNOTATIONS.md) and [answer key](reference/answers.json). Local only.
- Workbench and logic. [Static app](app/), [core validation/counting](app/core.mjs) and [tests](tests/core.test.mjs).
- Workbook, management data and complaint reports. [Workbook](exports/TextileTrack.xlsx), [reference-based example reports](exports/EXAMPLE-reports.json), [ranked example summary](exports/EXAMPLE-ranked-summary.txt) and [current accepted-report export](exports/accepted-reports.json).
- Evaluation, report, demo, viva and reflection. [Evaluation protocol](docs/evaluation.md), [editable PDF source](docs/report-source.json), [draft PDF](exports/TextileTrack-draft.pdf) and [demo, viva and reflection](docs/demo-viva-reflection.md).

## Submission status

Generated materials are ready for demonstration. Real sessions and adjudication remain pending. Confirm the 30 case labels and audit both matched tool runs. Run the fixed 12-note reliability batch ten times under matched conditions. Capture both one-factor version comparisons, complete the timing study, verify current product facts, record the error log, review at least 20 actual production reports, build and reconcile a native pivot and regenerate the final materials. Keep real raw responses, the backup and genuine evidence captures together. Use synthetic examples only when labeled as demonstrations.
