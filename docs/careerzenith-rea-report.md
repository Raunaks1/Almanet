# CareerZenith investigation report

## Latest verified signed-in findings — 24 December 2026

This section supersedes earlier statements that authenticated workflows are awaiting sign-in. The user signed in and explicitly authorized creating and testing a new synthetic resume only. Existing user resumes were not opened or edited. **The core scoring, editor persistence, one AI revision, and one manual-job matching flow were exercised successfully. A second contrasting job and PDF export remain incomplete.**

### Evidence and account footprint

U01–U09 below refer to direct `mcp__cua_repl` accessibility observations in the signed-in browser, recorded in this conversation and summarized here. They are not REA Evidence IDs or network captures. The prior REA bundle analysis and offline scoring probes remain independent supporting evidence. REA MCP 6.9.0 has now answered `binary_session` successfully; earlier claims that MCP tools are absent are historical.

One new record was created: **REA Synthetic Test — Fictional Candidate**, resume-builder ID `47f26dec-92ee-44df-a675-5d5574e4f343`. One manual analysis was saved: **Synthetic React Frontend Developer**, fictional company A, analysis ID `b08c8e7a-65a3-4950-831a-30448e39176f`. Both are left available for review. No application, recruiter communication, bookmark, payment, existing-resume modification, or account-wide active-resume change was deliberately performed.

The synthetic person is Alex Example, using reserved `example.com` contact/portfolio data and a fictional phone number. Education and employment were explicitly labelled fictional. Built-in sample experience text was used to exercise the staged rules; it is test content, not a claim about the user. The saved five-skill set was JavaScript, PHP, React, Git and PostgreSQL. Project technology evidence later included React and JavaScript. This records actual persisted data, including PHP, rather than the initially intended TypeScript selection.

### U01–U05: readiness and editing

The dashboard creation dialog offered Upload File and Create New Resume. Creating a blank resume opened a builder with editor/customisation/readiness/job tabs and placeholder sections. Title editing was inline; content edits used Save/Cancel forms or focused dialogs reached through issue Fix actions.

| Observation | Saved change | Readiness result |
| --- | --- | --- |
| U01 | Newly created blank resume | 10%, Poor; three pending, three completed checks |
| U02 | Fictional name, headline, email, phone and location | 13%, Poor; contact issue removed |
| U03 | Five skills | 17%, Poor; skill-count issue removed |
| U04 | Fictional degree/institution and 2022–2026 year-only dates | 23%, Okayish; next-stage issues surfaced |
| U05 | Named project, React technology, two accepted AI bullets | 27%, Okayish; project-context issue removed |
| U05 continued | Fictional sample employment with dates, tech stack and bullets | 47%, Above Average |
| U05 continued | Fix action removed empty summary section | 50%, Above Average |
| U05 continued | Second project technology | 53%, Above Average |
| U05 continued | Correctly typed Website link using `https://example.com` | 70%, Good; 21 completed checks and two pending warnings |

The jumps are observed aggregate states, not an assertion that each field is worth a fixed number of points. Clearing a stage exposes later checks, as predicted by the static engine. At Good, nonblocking warnings about metrics and project URLs remained.

An initial portfolio Fix inserted a LinkedIn-typed entry. Relabelling it Portfolio while using example.com left a link-mismatch warning. Removing that synthetic entry and adding a Website-typed example.com entry resolved the stage. This verifies link-type-aware validation, not just URL presence.

At 27%, a full page reload initially rendered loading/default state, then restored the synthetic title, fields, accepted AI bullets and 27% score. This verifies persistence across reload; it does not distinguish server versus local storage without a request trace or separate-device check. [U05]

### U06: AI suggestion, review, apply and persistence

The project description was controlled synthetic input: a React task tracker using reusable components/local storage, followed by keyboard navigation/form validation. Improve with AI showed a generation indicator and a stop control. It then offered Cancel and Accept with a suggested revision. Accept changed the editor to a bullet list and changed the second bullet's verb from Added to Implemented. Saving the form updated the preview; a reload retained the accepted text.

For this single sample, no new numbers, employers, technologies or achievements were introduced. This is a successful UI-level AI test, not a general factuality guarantee or proof of the underlying model/provider/prompt. Cancel, stop, service failure and stale-response behavior were visible or plausible controls but were not exercised. No chat assistant conversation or job-wide Optimize with AI run was completed.

### U07: verified optimisation prerequisite

At 27%, Start New Analysis displayed a dialog requiring at least Good readiness and linked back to score improvement. At 70% Good, the same action opened the job-board/manual-job picker. This verifies a label-based readiness prerequisite in the exercised build; it does not establish that every optimisation entry point enforces the same gate.

### U08: manual job extraction and personalised result

Manual entry required company, job title, posting link and rich-text description; job ID was optional. The synthetic job requested React, JavaScript, reusable components, keyboard accessibility, form validation, optional Git and a computer-science degree, with no minimum experience. It used a reserved example.com posting URL. Analyze & Optimize Resume created a saved analysis, disabled the submit control, and showed staged requirement extraction.

The settled result was **52/100 overall** alongside **70% Good readiness**. An initial 0/100 during transition was not the settled result. React and JavaScript were Strong match; reusable components and form validation were Moderate; keyboard accessibility was Missing despite the resume's related keyboard-navigation wording. The role panel marked the fictional computer-science degree Perfect, while the React frontend role criterion could not be verified and offered a manual confirmation control. No manual confirmation was applied.

These observations corroborate section-sensitive keyword scoring and show a phrase/synonym limitation in this sample. They do not isolate the contribution of each factor or establish extraction determinism. The saved analysis appeared in the optimisation history/list with the supplied job/company labels. Job-wide AI optimisation was available but was not clicked.

### U09: job-board picker match indicators

When opening New Analysis from this same synthetic builder, the embedded real-job list showed personalised match indicators and Optimise actions: examples included 30% for a machine-learning role, 18% for a product-management role and 37% for a Java full-stack role. These were displayed results, not submissions or applications. The modal did not show a different active-resume selector; its invocation from the synthetic builder supplies context, but no network/body capture independently proves the resume ID used for every card.

### Remaining gaps and stop condition

The second manual-job entry was not executed: automatic approval review failed because of a usage limit, explicitly stating that the action had not run and that this was not a safety determination. On the subsequent continuation, CUA reported that the browser access host was unavailable. No alternate automation was used to bypass that review or retrieve signed-in credentials/session tokens.

Outstanding checks: second controlled JD comparison; job-wide AI optimisation/history; AI cancel/stop/failure; PDF download and selectable-text extraction; upload parsing; responsive/keyboard audit. Export controls were observed only. Successful tests above complete meaningful core paths, not an exhaustive product certification. The synthetic resume and first analysis remain saved for resumption. No further Codex restart is required for the now-connected REA MCP server.

### Almanet implications

Provide clear score-versus-match labels, staged actionable feedback, focus-targeted Fix actions, explicit AI review/apply/save states, saved job-analysis history, manual requirement confirmation with provenance, and a visible prerequisite explanation. Improve on the observed keyword limitation by explicitly documenting aliases and evidence placement. Do not insert unsupported skills merely to raise a score. Treat builder loading states distinctly from a real zero score. Keep source content and accepted revisions traceable.

The remaining sections are historical checkpoints; use this section for the latest authenticated status.

## Current investigation checkpoint after restart

REA CLI now verifies substantive feature bundles and anonymous browser workflows. MCP operations remain absent from this chat's exposed tool inventory despite the user's restart; this pass uses actual REA CLI Evidence, not a claim of an MCP connection. No further restart is needed for CLI work. **Signed-in scoring, editing and AI result verification is awaiting user sign-in.** The user has authorized a new synthetic resume in their own account; existing personal records must not be opened.

### New evidence

| ID | Artifact / Evidence ID | Scope |
| --- | --- | --- |
| R01 | `careerzenith-anon-runtime.json`, `ev_298e206779daed438cbd10a3e66ec1f36e56de1a039d9e8be33c18bdcf6e83d0` | Fresh-profile homepage, DOM/accessibility/network |
| R02 | `careerzenith-dashboard-runtime.json`, `ev_6ffc871cc30ed8aa2e731dd139d12ffae918f6ac0055d2f9f85e5d3c9fd152df` | Anonymous dashboard and tour |
| R03 | `careerzenith-new-resume-runtime.json`, `ev_7963f5d9b7c1307c5d98354008c29d15fc53a5f33f7806c91c1a21d77b433971` | Tour dismissal → upload/create → sign-in dialog |
| R04 | `careerzenith-jobs-runtime.json`, `ev_5d14c87f00c38d10bcee860705b385241218772ab2326b955ba81e8f173858a9` | Public populated job board and observed list request |
| S01 | `careerzenith-feature-static-evidence.json.gz`, `ev_96440868138da741ae7d3e616560ce5aad8e981f4d861af5c079c554f6849e08` | REA static analysis of four selected public bundles |
| P01 | `careerzenith-score-probe-results.json` | Ordinary Node offline execution of two inspected shipped module factories; not REA runtime Evidence |
| P02 | `careerzenith-asset-provenance.json` | Exact public asset URLs, sizes and SHA-256 digests for selected bundles |

S01 examined four JavaScript files (188 recovered modules, zero parse failures); 71 other script sources were not examined. Semantic coverage is partial and truncated by graph limits. Complete Evidence was gzip-compressed from approximately 108 MB to 18 MB without discarding records. Static call candidates do not establish runtime execution. Runtime captures used provider-owned temporary Chrome profiles and reported successful owned-process termination. These are isolated observations, not performance benchmarks.

### Resume entry: verified authentication boundary and demo data

R02 shows the dashboard's initial guided tour in a fresh profile. R03 dismissed the tour and activated Upload or Create Resume. A dialog requested sign-in before upload/create, with Google or email OTP choices. No account or email was submitted in this clean-profile run. This verifies the gate for this entry point; homepage copy about no-login checking remains a claim about a potentially different flow.

The dashboard bundle (`ec2228a92904-page-7fcd2a92fdf34d11.js`, character offset 18428) defines rows with `dummy-resume-*` IDs. That static evidence and the clean-profile reproduction resolve the earlier uncertainty: the observed anonymous rows are dummy dashboard content. They are not evidence of private-account access or completed scoring. [S01, R02, P02]

### Job matching: recovered client calculations

The public scoring chunk (`5542126c56c1-2230-ab6897b60c14ac0a.js`) contains module 62495 and text helpers in module 79368. Source character offsets 69188–78500 cover the relevant scoring region; use the asset digest in P02 to identify the exact version. Findings below are static and offline-function verified; no signed-in match screen has yet been exercised. [S01, P01]

| Keyword evidence placement | Returned score | Verification |
| --- | --- | --- |
| Absent | 0 | Synthetic probe |
| Skills only | 25 | Synthetic probe |
| Description only | 50 | Synthetic probe |
| Skills plus description | 75 | Synthetic probe |
| Summary plus another relevant section | 100 | Synthetic probe of summary plus skills |
| Description in a hidden entry | 0 | Synthetic probe |

Static code also considers role/title, headline, technologies, aliases and visible entries. Required and optional keyword groups are averaged separately, then combined with 70% required and 30% optional weight when both groups exist. If only one group exists, it receives the full weight; neither group yields zero. This weighting is statically established; the eight-case probe did not separately test every group/alias edge case.

With role-alignment criteria present, the overall client score is rounded from 25% ATS readiness + 50% keyword score + 25% role alignment. Without role criteria, it uses 25% readiness + 75% keywords. A separate job-match score normalizes just the keyword and role components. P01 verified overall 70 for inputs (80,70,60) with role criteria, and 73 for (80,70,0) without them. These weights describe the inspected build, not a universal ATS standard.

Role checks include date-based experience and education criteria. The experience implementation merges overlapping visible date ranges before summing, rather than simply adding all roles. Role criteria may also carry confirmations. These paths were inspected statically, not exhaustively executed.

### Readiness: recovered staged rule engine

The same scoring chunk's rule-engine region around offsets 53300–56320 organizes checks into seven stages and evaluates stages until the first stage with outstanding recommendations. It accumulates passed checks and derives a readiness label from the highest completed stage. Its percentage uses passed checks divided by total checks less ignored recommendations. Ignoring an issue and fixing it are therefore different events, even though ignored issues affect the denominator. [S01]

The label ladder contains eight levels, ending in apply-ready. Entry checks include education, skills, and experience-or-project presence. Later actions include section creation, field editing, page fitting, section ordering, typography and punctuation normalization. These are client rule/action observations, not proof of any actual parser's acceptance or hiring outcome. No real resume was scored and no signed-in fix action was executed.

### Editor and AI: evidence and remaining gaps

The large public editor bundle (`13509c128805-1019-43cbd1c131cf7436.js`) contains structured form editors, sample-fill controls, add/edit/remove paths, immediate/deferred sync hooks, and item-improvement hook call sites. It also declares job-analysis/optimisation UI state. This establishes that client editing and improvement interfaces are delivered; it does not verify saved content, provider responses, streaming, model identity, factual preservation, undo, or export fidelity. [S01]

Authenticated runtime verification still needs: create an explicitly synthetic draft, score a known sparse/dense example, edit a field and rescore, test AI on a truthful synthetic bullet, accept/reject a revision, compare match results for two jobs, and inspect an exported PDF's text. No login bypass, private-record inspection, provider invocation or account mutation was performed by the clean-profile REA runs.

### Public jobs: verified populated list and network boundary

R04 captured actual job listings after settling, correcting the earlier extraction-only uncertainty. It observed a successful GET to `https://api.careerzenith.ai/job-board/user/?ordering=-created_at&page_size=12&page=1` returning 200. This establishes a separate API origin and the observed first-page/newest-first request. Search, saved-job and active-resume controls were present. No application, bookmark write, or direct API probe was performed. Filtering and personalised matching remain separate unverified workflows.

### Checkpoint conclusion

Node/SDK readiness, actual REA analysis, the anonymous auth gate, demo dashboard data, public job loading, and eight offline scoring cases are now verified. Editor persistence, AI output, and end-to-end personalised matching await signed-in synthetic testing. Earlier sections below are historical evidence and are superseded where this checkpoint provides stronger evidence.

## Latest status: SDK repaired and REA analysis verified

Apple Software Update successfully installed **Command Line Tools for Xcode 27.3** (`Done with Command Line Tools for Xcode 27.3`, exit 0). The compiler now reports Apple Swift 6.4.4. This supersedes the unresolved SDK descriptions in the historical sections below.

The previously failing REA `analyze-javascript-application` operation completed with exit 0 after normal helper compilation. Complete Evidence is saved in [careerzenith-sdk-repaired-evidence.json](careerzenith-sdk-repaired-evidence.json), parent Evidence ID `ev_814861cee3b352596b533bd44ac81c3dcf3ccc8fa763995deba1cbc9319aa1ea`. This verifies the REA JavaScript provider works with the repaired SDK. Its target was the retained homepage bootstrap only; its partial application coverage and 27 semantic unknowns do not establish scoring, editor, or backend behavior.

**B04, live browser observation:** `/job-board` rendered All Job and Saved Jobs controls, a search input with initially disabled submit, an active-resume sign-in control, experience, job-type and sort controls. The experience menu exposed All Levels, 0–1, 1–2, 3–5 and 5+ years. A subsequent attempted selection encountered a changed page, and a fresh snapshot showed `/dashboard`; no filtered result or cause of that navigation is established. Resume records were not opened. This adds verified controls to E03, but not verified matching or filtering results.

Codex registration is healthy; restart Codex to expose newly registered MCP tools. CLI analysis works without restarting. Full product investigation remains incomplete: successful provider verification is distinct from feature reconstruction, and account/private-data boundaries still apply.

## Follow-up recovery and verified runtime observations

### SDK repair diagnostic follow-up

REA doctor now returns `healthy: true` for the explicitly scoped Codex check: Node 24.24.0 and Codex registration both pass. This does not certify the JavaScript provider. Codex must restart to load its newly added MCP registration; CLI diagnostics work without that restart.

`xcrun --show-sdk-path` selects `/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk`, a symlink to MacOSX15.4.sdk. Direct inspection confirms that SDK's `AE.h` line 41 includes `AE/AERegistry.h`, but the corresponding Headers directory contains `AERegistry.r` and no `AERegistry.h`. The installed MacOSX14.5.sdk also lacks that header. Switching between these installed SDKs therefore does not establish a repair. The selected Swift compiler is Apple Swift 6.1 and clang is Apple clang 17.0.0. No alternative Xcode.app installation was found in /Applications.

Apple Software Update scans were started to discover a supported repair package but have not returned a package list. No SDK update or replacement has been applied. The SDK issue remains unresolved; no missing headers were synthesized, no checks disabled, and no successful feature analysis is claimed. The investigation cannot be marked complete on the basis of healthy registration alone.

This section supersedes the earlier Node/browser blocker descriptions below; the original investigation remains historical. Full investigation is still incomplete.

- Installed isolated Node **24.24.0** at `/Users/raunakshaikh/.local/share/rea-runtime/node_modules/.bin/node`. REA **6.9.0** launches successfully under that runtime; system Node was not replaced.
- Ran REA's reviewed setup plan and applied Codex registration. Setup returned `status: ready`, `appliedActions: [configured_codex]`. It targeted `~/.codex/config.toml`, with planned backup `~/.codex/config.toml.rea.backup`, preserving unrelated settings. Restart/reconnect Codex to load the new MCP server; setup success alone does not establish a live MCP connection.
- Browser access is restored through the in-app browser. The homepage loaded. Activating Create Resume led to `/dashboard`. Resume records were unexpectedly visible; no record was opened, exported, or inspected further, and their contents/names are intentionally excluded here. Whether these were demonstration records or session-owned records was not established. This blocks treating that dashboard as a verified anonymous journey.
- **B01, direct browser observation:** `/resumes` rendered search, category controls and eight template cards. Choosing Low Content left one card and changed the URL to `/resumes?category=low`. This verifies category filtering in the observed session.
- **B02, direct browser observation:** entering `zzzz-no-template` in the search field produced `/resumes?q=zzzz-no-template&category=low`, zero matching count, a no-results message, Clear search, and Clear filters controls. Reset behavior was not verified: the temporary browser tab had been cleaned up before the next action.
- **B03, direct browser attempt:** navigation to the linked low-content detail route timed out. This is a tool/session observation, not proof of a site outage.
- Actual REA static analysis was attempted against the previously downloaded homepage bootstrap. The first attempt failed compiling the macOS ownership helper under sandbox restrictions. The explicitly approved retry outside the sandbox reached a distinct failure: selected Command Line Tools SDK cannot resolve `AE/AERegistry.h`. `xcode-select -p` reports `/Library/Developer/CommandLineTools`; no alternative Xcode SDK exists at the standard inspected path. No helper compilation protection was disabled and no SDK files were patched.
- Failure Evidence bundles are retained as `careerzenith-bootstrap-rea-evidence.json` (sandbox attempt) and `careerzenith-bootstrap-rea-verified.json` (outside-sandbox retry). Despite the latter filename, **both record failed/partial analysis, not verified feature recovery**. The latter's parent Evidence ID is `ev_bea0bcbf69b76e93e83cd68d6723f62c05b7ccc54b1bae16d130822fbade473b`; no algorithm or backend conclusions follow from it.

Newly supported implementation requirements: category state should be represented in navigation state, category and query filters should compose, and a no-results state should provide clear recovery controls. These are verified observations B01–B02, while the remaining editor, upload, scoring, AI, export, mobile and keyboard questions remain open.

The outstanding platform repair is a working Apple Command Line Tools SDK or an existing compatible SDK selected by its normal toolchain configuration. A Codex restart is additionally needed for MCP tool availability. Neither is evidence that REA analysis succeeded. No account access, private resume analysis, or full feature investigation is claimed.

Date: 24 December 2026. Target: https://careerzenith.ai/. Destination project: Almanet.

## Status and scope

**Partial investigation: public documents and a small delivered-asset inspection completed; REA analysis and interactive verification blocked.** This is not a complete reconstruction of CareerZenith. It supports feature planning, not claims of implementation parity.

The REA skill was read. No REA MCP operations are exposed to this session. The installed `rea` launcher was found, but both version and diagnostic commands exited before analysis: it requires Node 22.23.4+, 24.22.1+, or 26.12.1+; the installed runtime reports 22.9.0. No Node upgrade, MCP registration change, or provider installation was made. Browser automation separately returned “browser access host is unavailable.” Consequently there are no REA Evidence IDs, screenshots, keyboard observations, mobile measurements, or network captures in this report.

Public page extraction through the web tool and read-only HTTPS asset downloads supplied the evidence below. Tool fetch errors mean this tool could not retrieve a page; they do not prove that the page is broken, gated, or unavailable to ordinary visitors. No credentials, private data, real resumes, uploads, account changes, applications, API mutations, or payments were used.

## Executive findings

- Public resume content advertises an upload-to-feedback journey, an assistant, and rewriting; its actual outputs and scoring algorithm remain unverified. [E01]
- A public template catalogue supplies concrete layout-selection concepts. Editing, export, and preservation of the original are documented claims rather than exercised behavior. [E02]
- Public job navigation exists, but extracted content did not expose a listing dataset or matching controls. It would be incorrect to infer that no client-rendered listings exist. [E03]
- Extension matching and tracking are described in the privacy policy, not verified by installing the extension. [E04]
- Almanet already contains much of the resume preparation pipeline. Extending the existing editor is a better starting point than building a duplicate studio. [L02–L06]

## Evidence ledger

Confidence describes the specific observation, not the truth of a vendor's promise. Web extracts may have their own crawl times and are not equivalent to a freshly exercised UI. Sources were accessed during this investigation.

| ID | Source and locator | Evidence type | Confidence / coverage |
| --- | --- | --- | --- |
| E01 | [Homepage](https://careerzenith.ai/), upload area, assistant/suggestions sections | Public page extraction | High for presented copy; unverified operation |
| E02 | [Templates](https://careerzenith.ai/resumes), catalogue and FAQ | Public page extraction | High for catalogue content; unverified actions |
| E03 | [Job board](https://careerzenith.ai/job-board), navigation and alerts area | Public page extraction | High for extracted links; incomplete dynamic content |
| E04 | [Privacy policy](https://careerzenith.ai/legal/privacy-and-policy), sections 4 and 5 | Published policy claims | High for publication; no implementation verification |
| E05 | [Community](https://careerzenith.ai/community) | Public page extraction, navigation only | Low feature coverage |
| E06 | [Mock interviews](https://careerzenith.ai/mock-interview), services/process/booking links | Public page extraction | High for published journey; no booking exercised |
| E07 | [Login](https://careerzenith.ai/login) | Web fetch error | Unresolved; no auth inference |
| E08 | [Low-content template](https://careerzenith.ai/resumes/low-content-resume-template), followed from E02 | Web fetch error | Unresolved |
| E09 | [Career intelligence](https://careerzenith.ai/career-intelligence/linkedin), followed from E03 | Web fetch error | Unresolved |
| E10 | Homepage HTML downloaded with curl; SHA-256 `ba7590355080a15b4b7b351fc2c78c4f620e8afce10d06ce780dba62919c2310` | Direct HTTP document, HTML parser | High for delivered document only |
| E11 | [Homepage chunk](https://careerzenith.ai/_next/static/chunks/app/page-5321d7aba8a39d1c.js), same deployment query as E10 | Direct HTTP JavaScript, 281 bytes | Bootstrap only; no feature implementation recovered |
| L01 | `AGENTS.md`, `package.json`, `vite.config.ts`, `src/App.tsx` | Local source read | Architecture and constraints; deployment not exercised |
| L02 | `src/lib/resume/analyzeResume.ts`, `atsLogic.ts`, `atsEngine.ts` | Local source / call-site inspection | Multiple deterministic scoring modules exist; full reachability not audited |
| L03 | `src/pages/ResumeEditor.tsx`, `src/components/resume/ResumeEditorLayout.tsx`, `src/lib/resume/pdfExport.ts` | Local source read | Editor and jsPDF export exist; export not executed |
| L04 | `src/lib/resumes.ts`, `src/lib/resume/useResumes.ts` | Local source read | Resume API and selection logic exist; backend not queried |
| L05 | `src/lib/ai.ts`, `supabase/functions/README.md` | Local source read | Rewrite client and function contract exist; deployment unverified |
| L06 | `src/pages/Optimise.tsx`, `src/components/resume/OptimiseModal.tsx` | Local source and call sites | Job lookup/analysis/editor handoff exist; workflow not executed |

Raw downloaded assets were kept in `/private/tmp/careerzenith-home.html` and `/private/tmp/careerzenith-page.js`. These are temporary and not durable evidence artifacts. E10's digest identifies the inspected response; remote deployments may change. No third-party source bundle is committed to Almanet.

## Public product map

| Route | Purpose / entry evidence | Status |
| --- | --- | --- |
| `/` | Resume entry, upload affordance, assistant/suggestion promotion [E01] | Document observed |
| `/resumes` | Searchable-looking catalogue, category controls, detail links [E02] | Document observed; filtering not exercised |
| `/resumes/low-content-resume-template` | Catalogue detail link [E02, E08] | Fetch unresolved |
| `/job-board` | Career navigation and job-alert promotion [E03] | Document observed; listings unverified |
| `/community` | Linked from job board [E03, E05] | Extract has navigation only |
| `/career-intelligence/linkedin` | Linked from job board [E03, E09] | Fetch unresolved |
| `/mock-interview` | Mentor interview marketing and external booking [E06] | Published flow only |
| `/login` | Directly requested authentication page [E07] | Fetch unresolved |
| `/legal/privacy-and-policy` | Footer policy link [E01, E04] | Document observed |
| `/legal/terms-and-condition`, `/blog` | Homepage footer links [E10] | Linked; not investigated |

This is a bounded inventory, not an exhaustive route crawl. No robots/sitemap enumeration or hidden-route discovery was performed. Exact destinations of button-only homepage calls to action were not established.

## Feature findings

### Resume import and feedback

User goal: discover problems in a resume. Public starting state offers a file chooser/drop target and advertises PDF/DOC, a 2 MB maximum, and access without login. These are presented constraints; validation was not executed. [E01]

Documented flow: choose a file → obtain scoring and recommendations. Only the entry document was observed. No parsing result, progress transition, rejection message, retry, score distribution, or fix application was captured. [E01]

Component inventory: entry CTA, upload affordance, format/size guidance, assistant and suggestion promotional blocks. The “thinking” example is page content, not evidence of an actual pending request. [E01]

Unknowns: MIME versus extension checks, DOC versus DOCX support, scanned PDF handling, parsing order, service calls, retention, scoring weights, and timeouts. Resolve with a working browser and a permitted synthetic upload session. Confidence: high on entry text, unknown on processing.

### Template selection and editor/export

User goal: reuse resume content in a suitable layout. The catalogue presents eight entries, a search affordance, and category counts separating college and content-density options. [E02]

Published journey: choose a layout → reuse saved content or import content → receive a separate layout copy → edit and export. Only catalogue content and the link to a detail route were observed; the detail fetch failed in this tool. [E02, E08]

Components: search field, category controls, cards, template links, explanatory FAQ. Unknowns: live filter matching, no-results state, keyboard control, selection persistence, preview sizing, pagination, and actual text extraction order of exports. Confidence: high for catalogue; operational claims unverified. [E02]

### Job discovery and tailoring

User goal: find opportunities and prepare a targeted resume. The retrieved job page supplies public product navigation and alert promotion, but did not expose job records or an exercised search/filter journey. No conclusions about filtering, sorting, pagination, apply actions, or match scoring can be drawn from that extraction. [E03]

The extension policy describes resume/job comparison and tailoring; this is a distinct documentary source and does not establish the job-board interface. Actual inputs, outputs, failure states, and API structure remain unknown. [E04]

### Assistant and rewrites

Public content advertises contextual assistance and wording improvements. No conversation, model output, acceptance/rejection UI, or provider call was observed. Promotional examples cannot establish hallucination prevention, actual context inclusion, or edit persistence. Unknowns require a permitted working session. [E01]

### Extension and job tracker

The policy describes a Chrome extension that uses selected resume and job-page context for matching/tailoring, stores tracked jobs, keeps local session/selection information, and names PostHog and Google services. These are published policy statements, not captured integrations. No extension package was downloaded or installed. [E04]

### Community, intelligence and interviews

Community content extraction was limited to navigation; intelligence retrieval failed. No content-feed, moderation, assessment, or scoring behavior is established. [E05, E09]

Interview content presents mentor-led practice with booking on another domain, followed by scheduling, attendance, and feedback. It does not establish an autonomous AI interview engine. No purchase, booking, slot lookup, or call was attempted. [E06]

## Comparison matrix

| Feature | Observed | Publicly claimed | Confidence | Unknowns |
| --- | --- | --- | --- | --- |
| Upload/scoring | Entry document | Score and actionable feedback [E01] | High copy / unknown execution | Parser, algorithm, states |
| Templates | Catalogue and categories | Reuse content, preserve original, PDF [E02] | High copy / unknown execution | Copy semantics, export fidelity |
| Jobs | Navigation and alerts | Career discovery [E03] | Partial | Dataset, filters, matching |
| Assistant | Promotional examples | Contextual resume help [E01] | Copy only | Context, provider, safeguards |
| Extension | Policy description | Match/tailor/track jobs [E04] | Documentary only | Permissions, endpoints, implementation |
| Community | Navigation [E05] | No additional claim established | Low coverage | All feed behavior |
| Intelligence | Navigation [E09] | No scoring behavior established | Unresolved | All assessment behavior |
| Interviews | Public explanation, external link | Mentor session and feedback [E06] | Documentary only | Booking and fulfillment |

## Technical observations

E10 contains `/_next/static/chunks/` script paths and `self.__next_f.push`; E11 registers `webpackChunk_N_E` and references other chunk identifiers. These strongly support a Next.js/Webpack client-delivery inference. They do not establish the exact version, hosting vendor, database, server architecture, or runtime of backend services.

E11 is a bootstrap module, not the scoring or editor implementation. No scoring formula, client validation code, state machine, provider implementation, or feature network endpoint was recovered. There is no observed network request trace. Policy-named integrations remain documentary claims. [E04, E10, E11]

No contrast measurements, responsive observations, keyboard audit, Core Web Vitals, PDF accessibility assessment, or performance benchmark was possible. Public text extraction is insufficient to certify any of these.

## Conceptual model and remaining checklist

The supported model is a set of public entry documents pointing toward resume preparation and career services. A browser → resume service → AI provider → database architecture is a possible design for Almanet, not a recovered CareerZenith architecture.

| Investigation question | Result | Evidence needed to finish |
| --- | --- | --- |
| What public feature candidates exist? | Partially answered [E01–E06] | Working interactive navigation |
| How does upload-to-score behave? | Entry only [E01] | Synthetic-file runtime trace |
| How do templates copy/edit/export? | Documented only [E02] | Catalogue and editor scenario |
| How do job filters/matching operate? | Unresolved [E03] | Rendered list and interaction capture |
| What is the proprietary scoring formula? | Unknown | Direct relevant implementation evidence; do not invent |
| What client framework is suggested? | Strong inference [E10–E11] | Broader version-specific asset evidence if needed |
| What is the backend architecture? | Unknown | Authorized server evidence; client strings alone insufficient |
| What already exists in Almanet? | Source-backed inventory [L01–L06] | Separate runtime verification for behavior/deployment |
| Are mobile and keyboard journeys usable? | Unresolved | Browser host, screenshots, keyboard scenarios |

To resume actual REA work, use an existing supported Node runtime if available or arrange a separately scoped runtime update, then run the installed launcher diagnostics. Restore browser access and capture only declared public actions. This report's ordinary web/shell evidence must not be relabeled as REA Evidence.

Recommended first candidate: an original template-selection/preview flow that preserves source content and reuses Almanet's editor/export model. Implementation details and authorization boundaries are in the companion plan.
