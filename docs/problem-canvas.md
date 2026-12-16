# TextileTrack problem canvas

**User and decision**  
A quality analyst at a fictional two-mill textile manufacturer in Surat reviews buyer complaints. The analyst needs to see which categories appear most often in confirmed returns and where a supervisor should inspect the underlying evidence.

**Input**  
A reproducible sample of 100 synthetic buyer notes with pseudonymous IDs. The case scenario describes about 250 complaints per month. The sample does not model the prevalence of actual issues in Surat.

**Output**  
One selected primary category per accepted complaint, original quotations, return outcome, uncertainty and review state. The management view ranks category frequency and confirmed-return counts. Secondary counts and denominators appear separately. Structured complaint reports can route safety issues for human attention.

**Pain point**  
Free-text notes mix buyer decisions and quality observations. An analyst must distinguish requests, completed returns, no return and missing information. Hand counts risk double counting multiple issues and repeated experiments.

**Success measures**  
Exact input-ID coverage, all supported fields quoted, one accepted version per ID, completed and requested returns counted separately, reconciliation with a native spreadsheet pivot, and a reproducible matched comparison of ChatGPT and NotebookLM. Evaluate time end-to-end including verification and correction.

**Risks and boundaries**  
Category errors, stale totals, unsafe inference, embedded instructions and loss of browser data. The tools assist with extraction and drafting. A human approves the reporting record and handles safety escalation. Operational action, personal information and causal diagnosis are outside this case study.
