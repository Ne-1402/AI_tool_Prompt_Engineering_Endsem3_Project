# TextileTrack workflow

Open the [workflow diagram](workflow.html) in a browser, or edit the [Draw.io file](TextileTrack-workflow.drawio) or [Mermaid source](workflow.mmd).

The production workflow takes synthetic buyer complaints and produces reviewed complaint categories, return outcomes, and counts. Use complaint **C002** for a live demonstration.

## 1. Prepare the input

In **Open recorded evidence → Batch & import**, select **Extraction**, one prompt version, and an ID such as C002. Click **Prepare batch**. Confirm the prepared heading says `P-C002 · extraction`.

- **Source notes** contains the original text and complaint ID.
- **Prompt** contains the instructions and required JSON structure.
- In ChatGPT, paste the source and prompt into one message. In NotebookLM, add the notes as a text source and paste the prompt into the notebook chat.

## 2. Extract facts, then classify

1. Send the Extraction prompt with the source. Start timing at Send and stop when the complete reply appears.
2. In TextileTrack, choose **Paste tool response**, paste the complete reply into **Original response**, record the tool and session details, and click **Save run and validate**.
3. From the validated extraction in **Review queue**, click **Prepare classification for this batch**. The new prompt includes the validated extraction. Send the new prompt with the same original note, then import the classification reply.
4. If either reply fails validation, open **Record a corrected response** on that run or use **Open repair prompt**. Save the revised JSON and reason. The app retains the original reply.

For C002, extraction quotes the vertical tears and the buyer's decision to keep the goods. Classification should assign **C04 — Fabric damage or weaving defect** and **`no_return`**. The source gives no manufacturing cause.

## 3. Review and count

Validation checks the JSON structure, the expected complaint IDs, allowed values, and exact evidence quotes. In **Review queue**, compare the quotes with the source and judge whether they support the model's labels.

- For one complaint, enter initials and choose **Accept this version**, **Keep in review**, or **Reject**.
- For multiple complaints, click **Review batch**, read the pending cases, acknowledge safety findings where required, enter batch initials, and click **Accept reviewed batch**.
- **Overview** displays extracted, classified, pending and accepted counts. Its category and return totals use the accepted versions. Accepting C002 adds one C04 complaint and one no-return outcome.

## 4. Export and verify outputs

Open **Project files** for the accepted-record CSV, structured report JSON, evaluation CSV and project JSON backup. To independently cross-check counts, rebuild the workbook from the backup and compare its summary with a native PivotTable using primary category in Rows, return status in Columns, and complaint ID as Count in Values.

## Evaluation branch

The production form prepares new production batches. For a separate evaluation, use the fixed source packs and controlled prompts with the workbook capture sheets. The **Evaluation** page can display experimental runs already saved in a project backup. **Matched tool comparison** sends the same 30 notes and controlled prompt to both tools. **Ten-run reliability** repeats the same 12 notes and prompt ten times for one tool. The two prompt-version comparisons change one aspect of the wording at a time. Record original responses, elapsed seconds and findings in **Evaluation** and the workbook. Evaluation runs stay outside accepted production counts.

## Go/no-go decision

- **Go to review** when the response passes JSON, ID, label and quote checks. **No-go** on failure until the corrected response passes.
- **Go into the totals** when the reviewer accepts the classification and completes any required safety review. **No-go** for pending or rejected complaints.
- **Go for a supervised classroom demonstration** using synthetic notes. **No-go for operational use** until quality and reliability on representative data, safety handling, privacy and process sign-off are established.
