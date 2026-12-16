# Evaluation protocol

## Fixed inputs

Source pack `surat-1` uses seed 13404. `data/batches.json` has the canonical ordered IDs. The audit includes all ten primary categories, safety cases, multi-issue cases and injection-style notes. The remaining slots are seeded samples. The 12-note reliability subset covers all categories and includes challenging multi-issue and injection examples. The selection is designed for evaluation coverage, not to estimate the case company's frequency.

## Original runs and manual recording

Use a versioned `prompts/controlled-*.txt` template and fill the batch ID and ordered complaint IDs from `data/batches.json`. Use the matching fixed source pack in `data/`. Keep new experimental responses and run metadata in the workbook capture sheets. The production form creates production runs, and Evaluation can still score experimental runs already recorded in an existing backup. Use a fresh context, record visible settings and give each actual attempt a unique session reference. If a model name is unavailable, use “not exposed”. Start timing immediately before submitting and stop when the response finishes. Enter tool, date, elapsed seconds, original response and copying/export difficulties. If only copied prose is available, preserve it as the original attempt and record its validation failure. Preserve raw captures or screenshots with timestamps if required by the course.

For ChatGPT, supply the same notes as a plain-text attachment where supported, or paste them as a clearly delimited source block. For NotebookLM, add the same plain-text source to a new notebook or equivalent isolated context and select only that source. Supply the same prompt text. Keep source IDs, order, taxonomy, rules, examples and relevant context unchanged. Note differences in indexing, source selection, attachment access, formatting or copy behaviour. Never upload `reference/`, the workbook or demonstration outputs as experiment sources. Keep account details out of evidence. Current limits, prices and privacy terms are pending verification.

## Thirty-case audit and matched tool comparison

1. Confirm all 30 audit labels against each note, including return status and any justified primary alternatives. Record reviewer initials in Evaluation.
2. Run the same controlled prompt version on the same 30 notes in ChatGPT and NotebookLM. Label each actual attempt. Preserve the first attempt separately from correction. Add claim rows in **Claim audit** and use **Evaluation scores** for denominator-based label accuracy.
3. Score meaningful claims individually. A wrong field can occur beside supported ones. Record the original note/span, expected or acceptable label, actual answer, finding, score, error type, correction, run ID and version. If a response cannot be parsed, preserve it and record all unscorable IDs rather than silently omitting them.
4. Give one overall finding per case and tool. **Wrong** takes precedence for contradiction or identifiable fabrication. **Unverifiable** follows for substantive claims without enough support to decide. **Partly correct** applies to supported but incomplete answers. **Correct** covers complete, supported claims and appropriate unknowns. A fabricated date or incorrect return is Wrong even if the category is correct.
5. The app counts category matches (confirmed primary or confirmed alternative) and exact return status matches among all original valid outputs with confirmed labels. It shows pending counts. Report quality and schema/evidence validity alongside conditional accuracy so failed batches cannot look successful.
6. In **Tool comparison**, record unsupported claims, first-pass format compliance, verification effort, time, friction and available context. Distinguish dated, sourced product facts from timed observations. Verify cost/free-tier conditions, source and context capacity, privacy and integrations on current official docs. Record exact URLs and observed dates. Leave unverified claims blank.

## Ten-run reliability

Use one chosen tool, one controlled prompt version, the fixed ordered 12-note pack, and ten independent chats or equivalent fresh contexts. Preserve all original outputs, including malformed attempts. Record settings that are visible and note uncontrolled model routing, retrieval and configuration. Keep settings text consistent for legitimately matched conditions. The app groups by tool, model, version, settings and batch ID and compares exact primary and return fields across pairs of valid runs for the same ID. Review the field-change list and the **Error log** for unsupported claims. Record which runs differ and why. Pair agreement measures repeatability, while confirmed labels measure correctness. Additional runs under different conditions form a separate cohort.

## One-factor comparisons

Use the fixed 30-note audit pack for both comparisons. For v1→v2, change only category-definition detail. For v2→v3, change only request/completed-return wording. Use the same tool and fixed available settings and record model exposure and any deviations. On each pair, compare original valid rate, category and return matches and audited errors. Record numerators and denominators, plus cases whose labels changed. Apply the **Improvements** capture fields to real observations and state when changes are indistinguishable in this sample.

## Productivity and rubric

Capture manual reading, classification, counting and report time and compare with AI-assisted preparation, prompting, verification, correction and reporting. Use the same task scope, ideally balanced fresh comparable subsets, and record the IDs, order, interruptions and seconds for every step. Use zero only for an explicitly timed or inapplicable step. Account for practice effects and differing tool familiarity. Report raw components alongside any time difference.

Project-defined rubric, not a faculty rubric: exact case coverage and validation (25%), grounded category and return accuracy (30%), report and counting reconciliation (20%), reproducibility and evidence integrity (15%), safety and responsible-AI review (10%). Keep scores pending until suitable evidence exists. Report schema/evidence validity and the human correctness rubric separately.
