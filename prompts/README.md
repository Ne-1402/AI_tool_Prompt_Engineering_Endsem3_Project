# Prompt library

Every stage has three text templates. Replace the placeholders before sending. Workbench buttons assemble a prompt and source separately. Use only the source pack for the selected IDs.

| Version | Single changed factor |
|---|---|
| v1 | Baseline category names and basic return wording |
| v2 | Expand only the category definitions with inclusions, exclusions and illustrative examples |
| v3 | Expand only the wording distinguishing a request from a completed return |

The staged chain is extraction → classification → locally verified counting and review → report drafting. The controlled prompt combines the first two stages for comparable experiments. Repair is a documented correction, tracked separately from the original first pass. The report prompt treats status rules as interpretation guidance and preserves accepted labels verbatim.

Placeholders: BATCH_ID is the literal output batch identifier. INPUT_IDS is the ordered list. PRIOR is the validated upstream snapshot. STATS is generated locally. ERRORS, RAW and CONTRACT are needed for repair when used outside the workbench. All other output schemas are embedded. Source text is sent separately, with the same source order for both tools.
