# TextileTrack viva video transcript

Each browser screen comes from the workbench. Pasted responses are synthetic demonstration fixtures.

## 0:00 · TextileTrack viva walkthrough

**On screen** · Follow one synthetic complaint from the original note to a reviewed report.

This walkthrough shows how to present TextileTrack to an invigilator. We will follow complaint C zero zero one through extraction, classification, review, and reporting. The workbench screens are real. The pasted responses are prewritten synthetic fixtures, so the video records no actual ChatGPT or Notebook L M session.

## 0:22 · Pick the right workspace

**On screen** · Open the local workbench. Use Open recorded evidence for a genuine live session.

The workbench opens in Synthetic demonstration, where the dashboard contains twenty example records. For a genuine session, click Open recorded evidence. I use that screen in an isolated practice browser so you can see the actual import buttons. My fixture responses will stay out of your project.

## 0:43 · Start in Complaint library

**On screen** · Search for C001, open the matching row, then read the two key facts aloud.

Click Complaint library, search for C zero zero one, and expand the note. Point to three pallets against four listed. Then point to the words that say the goods were sent back and receipt was confirmed. These two phrases support different claims.

## 1:00 · Prepare Extraction for C001

**On screen** · Batch & import → Extraction → v3 → Production workflow → C001 → Prepare batch.

Go to Batch and import. Select Extraction, prompt version three, and Production workflow. Replace the default list with C zero zero one. Click Prepare batch. The first prompt asks the model for the facts and exact source excerpts. The final category is assigned in the next stage.

## 1:20 · Copy the source and the prompt

**On screen** · Copy source gives the complaint. Copy prompt gives the instructions and the JSON contract.

There are two separate boxes. The source notes box contains the complaint to analyse. The prompt box contains the task and output contract. Use both copy buttons, or download the plain text as a fallback. Keep the reference annotations and workbook out of the external tools.

## 1:40 · Send both blocks in one ChatGPT message

**On screen** · Paste the complete source first and the complete Extraction prompt second. Then send.

In a fresh ChatGPT chat, type Source Notes and paste the complete copied source. Below it, type Prompt and paste the complete extraction instructions. Send the message and note the time. If ChatGPT returns JSON, copy the entire response, from the opening brace through the final closing brace.

## 2:01 · Put the note in Sources and the prompt in Chat

**On screen** · Create a fresh notebook, add the full source text, then ask using the full copied prompt.

In Notebook L M, use a fresh notebook. Add the copied complaint text as a source and select that source for the question. Paste the same extraction prompt into the notebook chat. Copy the whole answer. If the tool adds prose or citations outside the JSON, record that friction and preserve the response.

## 2:22 · Paste the entire original response

**On screen** · Enter the tool and observed session details. Paste the complete reply into Original response.

Back in TextileTrack, select the tool and enter the visible model name if shown, run date, elapsed seconds, and a session reference. Paste the whole reply into Original response rather than just the summary. Click Save run and validate. The response and placeholder timings on this screen are demonstration fixtures.

## 2:44 · Keep evidence from the first attempt

**On screen** · Review queue → check the validation result → expand Original response and the C001 record.

Review queue shows whether the response passed the schema and exact quotation checks. If it fails, keep the response that was recorded. Ask for a correction using the repair prompt, or document a human correction with a reason. The corrected extraction is what the next stage can use.

## 3:03 · Classification uses the validated extraction

**On screen** · Select Classification for C001. Send the new prompt with the original source and import the reply.

Return to Batch and import and select Classification for the same complaint. Prepare the new batch. Notice the validated extraction inside this prompt. Send it with the original note using the same ChatGPT or Notebook L M placement. Back in TextileTrack, paste the entire classification reply as a new recorded run.

## 3:25 · Verify C07 and the completed return

**On screen** · Compare notes and claims, enter your reviewer initials, then choose Accept this version.

Open C zero zero one in Review queue. Three pallets against four listed supports C zero seven, quantity shortage. Sent back and receipt confirmed supports returned. Check the excerpts on the right against the source on the left. Enter your initials and accept this version. A safety concern would require an extra acknowledgement.

## 3:47 · Show what changed on Overview

**On screen** · Show one accepted record, then point to quantity shortage and its confirmed-return count.

Open Overview. This accepted complaint contributes one quantity shortage and one confirmed return. Show the requested, no return, and unknown columns as separate outcomes. Explain that returned over accepted uses every accepted complaint in that category. Returned over decided only uses completed returns and explicit no-return cases.

## 4:11 · Open Reports and expand C001

**On screen** · Show the structured complaint report. Point out Print management summary and Export accepted reports.

In Reports, expand C zero zero one. Show the issue summary, category, return status, and evidence. The printable management summary uses the accepted data and calculated totals. Export accepted reports downloads the structured records. You can demonstrate these built-in outputs even when the external tools are slow.

## 4:34 · Review any external report draft

**On screen** · Prepare Report drafting, send the prompt and source, import the complete JSON, then review the prose.

If asked to show AI drafting, select Report drafting for the accepted complaint. The new prompt includes the accepted record and deterministic figures. Send it with the source and return the full reply. In Review queue, compare the draft with the original note and approve the prose only after checking it.

## 4:55 · Give both tools the same 30 notes

**On screen** · Choose Matched tool comparison and one version. The workbench prepares AUDIT-30.

For the comparison, choose Matched tool comparison. The workbench prepares the fixed thirty cases and a controlled prompt that combines extraction and classification. Give exactly the same source and prompt to ChatGPT and Notebook L M in separate fresh sessions, then import each actual answer with its own metadata.

## 5:16 · Repeat one fixed 12-note batch ten times

**On screen** · Choose Ten-run reliability. Keep the tool, prompt version, input IDs and settings matched.

Choose Ten-run reliability for the fixed twelve-note pack. Use one chosen tool and repeat the same prompt in ten fresh sessions. Keep each raw response and record the conditions. Agreement across runs measures consistency. You still need confirmed reference labels to judge correctness.

## 5:34 · Point to Evaluation and the local audit

**On screen** · Confirm the reference against the source, then show recorded scores or say that they are pending.

In Evaluation, show recorded attempts, validation status, and category and return matches with their denominators. Confirm the reference labels yourself before using them to score a run. If nothing has been measured, show the pending state. Do not present the twenty demonstration records as experiment results.

## 5:56 · Show Project files and the exports

**On screen** · Show the project JSON backup, accepted CSV, evaluation CSV, and the submission checklist.

Open Project files. Show the JSON backup that preserves responses and corrections, the accepted-record CSV, and the evaluation CSV. With the invigilator, connect each reported result to its note, prompt version, original tool reply, and reviewed record. The checklist shows what still requires genuine evidence.

## 6:19 · Walk through the evidence in this order

**On screen** · Show the data chain first, then the workbook and draft. State what has been measured.

Finish by opening the workbook. Show Raw complaints, Accepted records, Return summary, and Claim audit. If you created a native pivot, show primary category in rows, return status in columns, and count of complaint ID in values. If it is pending, show Pivot reconciliation. End with the draft report and state which experiments you actually ran.

## 6:45 · Leave the invigilator with one clear explanation

**On screen** · If a live response is unavailable, use the sample and identify it aloud as a fixture.

Here is a closing line you can use. TextileTrack turns synthetic complaint notes into traceable reports. A person copies the source and instructions into a tool, then brings the original answer back. I verify the claims, select the accepted version, and show how that evidence changes the return counts.
