# Almanet resume editor

Evidence comes from [the investigation](careerzenith-rea-report.md) U01–U09, the [implementation plan](careerzenith-feature-implementation-plan.md) and [offline probes](careerzenith-score-probe-results.json). The first column of observations describes the working tree at intake.

Feature | Current Almanet behavior | Verified reference behavior | Required change | Acceptance criteria | Verification status
---|---|---|---|---|---
Workspace | Fixed split, mobile toggle, save exits | Rename and saved reload | Adjustable panes and local transaction | Save, cancel, reload and switch without loss | Passed in isolated Chrome, including keyboard split and mobile switching
Content | Fixed accordions, visual hide only | Personal, links, education, work, skills and projects | Order, hide, dates, groups, rich text and custom content | Hidden items survive and disappear from output | Passed for supported sections, typed links and visibility. Formatting is line based
Presentation | HTML and jsPDF wrap separately | Template catalogue, PDF button only | Shared layout, type, spacing, fit | Selectable text, matching pages | Passed for synthetic Latin text, including multipage extraction
Readiness | Flat atsLogic issues | Staged fixes and separate warnings | Guide through fixes and allow ignore | Score changes only for content | Passed for email fix, ignore and restore
AI | Job-only suggestion review | Generate, stop control, accept and save | Cancel, reject, undo, stale checks | Source survives errors and rejection | Controlled responses passed. Live generation blocked
Jobs | Single selected context | One manual analysis and picker, separate scores | History, transparent criteria and comparisons | Two distinct jobs and retrievable history | Passed with selected context and two manual descriptions

## Data boundary

StructuredResume is authoritative. The legacy ResumeData in resumeModel.ts is a separate parser and has no role in this flow. Uploaded bytes and the extracted source remain separate from local edits. The existing extractor and parseRawTextToStructured feed the editor. Version 1 drafts extend the original object with optional metadata, scoped to user, job and resume. No change to Supabase tables or routing.


### Conversion and storage

- ResumeEditorSession reads a scoped structured draft first. On first open it can re-extract the stored file using the existing guarded reader. Save commits the complete draft in localStorage and updates the cancel baseline. A newer stored value blocks a stale save. The comparison is optimistic and does not provide an atomic cross-window lock.
- editorModel.visibleResume filters sections and entries for consumers. The underlying draft keeps hidden values and original date strings. Link label and type live beside each contact URL. Date flags change the presentation of the existing free-form date range. Use a start year with Ongoing.
- structuredResumeParser builds ordered, nonempty blocks. serializeStructuredResume strips whole-line emphasis for text analysis. The parent Optimise view reads the scoped draft and uses it for preview and rewrite targeting. Its previous plain-text handoff remains readable. Applying a rewrite across views checks the original text and job before changing the draft.
- pdfExport.layoutResume writes selectable jsPDF text and records the same lines and coordinates for the SVG preview. Classic centres the header and uses rules. Studio left-aligns the header and uses blue accents. Fit tests actual PDF page counts with a 10 pt floor. It leaves the document untouched when no candidate fits. Browser and PDF font rasterisation can differ. Built-in PDF fonts have limited Unicode coverage.
- Drafts and analysis history are local to this browser, account, job and resume. A manual analysis stores its inputs, time, confirmations and score when the draft is saved. Reopening recomputes live evidence against the current resume. There is no cloud draft sync. Cross-device storage would require an authenticated per-owner draft and analysis store with revision checks and owner access policies. The existing extracted source row is not a version store.

## Scoring decisions

Readiness retains atsLogic. Start at 100, subtract 15 per error, 8 per warning and 3 per informational finding. Add 5 for 250–900 words or subtract 5 for 1–249, then clamp to 0–100. Empty text and loading have no score. Strong starts at 70 and Fair at 40. A date range alone no longer qualifies as a phone. The ten check families are grouped into contact and skills, background, then writing. All checks affect the score. The pending view opens the first group with unresolved checks. Ignore changes triage only. Completed means the detector flags no issue, which does not establish the truth of a claim.

The editor uses atsEngine.matchKeywordsWithAliases for its job score. Missing gets 0, skills or technology alone 25, descriptive or role evidence alone 50, skills or technology plus descriptive evidence 75, and summary plus another evidence area 100. Required and optional means get 70% and 30%, or a single available group gets full weight. No terms means no score. The dictionary and labelled requirement lines are heuristic. Extra comma-separated terms allow domain-specific additions. Role fit uses title and degree wording, with manual confirmation for uncertain criteria including years. Confirmations and readiness are separate from job match. The parent Optimise screen retains analyzeResume's broader composite. Its cache now includes the full job and reuses one resume keyword scan.

A job can be explored at any readiness. A URL is optional so a user can analyse private descriptions. No application, outreach or external posting fetch occurs. Scores are writing aids and do not predict hiring decisions.

## Verification on 24 December 2026

- Local Chrome mounted the actual editor session with fictional extracted text, a synthetic selected job, a memory router and local browser storage. This isolated the editor from real accounts. It did not exercise sign-in, the verification gate, remote storage or a live job picker. Existing PDF import tests cover parsing separately.
- Edited contact details, summary, employment, education, projects, skills, groups, certifications and custom awards. A mismatched LinkedIn URL showed a warning. Changed order, hid a project, saved, reloaded, compared preview text, cancelled an edit and restored the hidden project. Verified a conflicting newer draft blocked save.
- Adding an email changed readiness from 41% to 56%. Ignore, restore and field focus worked. The same resume matched React/JavaScript with optional Git at 69% and Java/Spring Boot with optional Kubernetes at 0%. Both snapshots survived reload. These results are specific to this fixture.
- Checked keyboard resizing, switching to preview with Enter and a 360 × 810 viewport. Inspected the downloaded one-page Studio PDF with PDF.js, including its rendered page, contact link, dates, bullets and last award. The 120-bullet test compared the pages and extracted text, and rejected an unreadable single-page fit.
- Controlled browser responses exercised cancellation, stale rejection, discard, apply, undo and HTTP 503 preservation. Live requests returned 404 from the configured Supabase improve-resume endpoint. The development proxy returned 500 because the router refused connections on 127.0.0.1 port 31415. Starting the installed app did not restore service. Production needs the existing Edge Function deployed to the configured project with a server-side OPENAI_API_KEY or GEMINI_API_KEY and an authenticated invocation check. The development proxy stays development-only. No deployment took place.
- AI prompts constrain rewrites to supplied facts. Numeric changes and newly detected dictionary skills block acceptance. Human review remains necessary for employers, qualifications, non-dictionary tools and changes of meaning. Real model output and quality are unverified.
- npm run test passed 183 tests across 14 files, including eight new studio tests. npm run lint passed with existing warnings. npm run build passed with the existing large-bundle warning.

## Implementation files

The editor page manages the session and draft lifecycle. ResumeEditorLayout, ResumeEditorSidebar, EditorFields, StudioPanels and their styles cover editing, presentation, checks and history. ResumePreview and pdfExport share pagination. Types, editorModel, structuredResumeParser, editorAnalysis, atsLogic, atsEngine and analyzeResume handle conversion and scoring. OptimiseModal, AIChatPanel, AIDiffCard, the AI client and the improve-resume function handle the review path. Regression cases live in src/lib/resume/studio.test.ts.
