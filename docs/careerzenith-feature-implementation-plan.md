# CareerZenith-inspired feature plan for Almanet

## Latest plan update from signed-in synthetic testing

Documentation-pass verification: `npm run lint` and `npm run build` both passed; lint reported existing warnings. This pass changed only the two reports. Other application-source changes already present in the worktree were not authored by this investigation.

The user authorized testing in their account with a new synthetic resume. That test now verifies blank creation, renaming, section editing, Fix-linked forms, staged readiness recalculation, accepted AI wording, save/reload persistence and one manual job analysis. The companion report's U01–U09 ledger records the observed states. These are direct CUA browser observations, separate from prior REA static Evidence and offline probes. REA MCP 6.9.0 is now connected; earlier absent-MCP and awaiting-sign-in notes below are historical.

The fixture remains saved as **REA Synthetic Test — Fictional Candidate**; existing user resumes were not edited. One synthetic React job analysis is saved with it. Readiness progressed through 10, 13, 17, 23, 27, 47, 50, 53 and 70 percent as staged issues were addressed. At 70% Good, the previously blocked job analysis flow unlocked. A manual React job produced a settled 52/100 overall result while readiness remained 70%.

### Requirements now supported by exercised behavior

1. **Readiness progression:** show current-stage issues, completed/ignored counts and why later checks appear. A label and percentage can represent different aspects of progress. At Good, warnings still remained; do not describe the resume as universally error-free.
2. **Fix actions:** distinguish immediate changes (the reference removed an empty summary) from forms requiring Save. Make the consequence visible before applying a destructive content action in Almanet.
3. **Link validation:** retain typed link metadata separately from its editable label. The reference rejected a LinkedIn-typed example.com link despite relabelling it Portfolio; Website-typed example.com passed. Avoid confusing the user with hidden type semantics.
4. **AI review:** source → generating/stop → proposed revision → accept/cancel → form Save → persisted preview. The observed suggestion strengthened a verb and formatted bullets without inventing metrics in that one case. Preserve source text, require review, and support undo in the independent design; undo/failure were not verified on the reference.
5. **Persistence:** saved synthetic title/content and accepted AI bullets survived reload. Show a loading state until the record loads; initial placeholders or a transient zero must not masquerade as saved results.
6. **Manual JD:** required company/title/posting URL/description, optional job ID, staged extraction, saved analysis, separate readiness/overall score and expandable requirement explanations. Consider whether requiring a posting URL is useful for Almanet's users before adopting that constraint.
7. **Evidence transparency:** React and JavaScript were Strong match, while related keyboard-navigation wording did not satisfy keyboard accessibility in the observed result. Use documented aliases, section evidence and cautious language. Manual requirement confirmation should record that it came from the user, not an automatic detector.
8. **Job discovery:** the synthetic builder's embedded picker displayed match indicators and Optimise actions on public jobs. Keep discovery, matching, saving and actual application distinct; this investigation sent no applications.

### Completion and limits

Core successful paths are exercised, but a second controlled JD, job-wide AI, cancel/failure handling, upload parsing and PDF text extraction remain unverified. The second manual-entry action was stopped by a usage-limit approval-review failure; later browser access was unavailable. Do not route around approval review or extract session credentials to continue. Browser access must be restored before those checks can finish.

Prioritize an original review/apply/save experience and coherent readiness-to-job flow around existing Almanet components, alongside the already proposed template slice. Reconcile the current app's scoring engines before changing rules. No reference source was transplanted and no application-source implementation was performed in this documentation task.

## Current implementation guidance from substantive REA evidence

The companion report's current checkpoint now includes actual REA analysis of four relevant public bundles, clean-profile workflow captures, and eight ordinary Node offline probes against the shipped scoring functions. Signed-in editor, AI and match outputs remain pending. The user authorized using their account with a new synthetic resume only; existing personal resumes remain excluded.

Verified reference behavior now supports these independent Almanet requirements:

- Distinguish structural readiness, keyword evidence and role alignment in the UI. CareerZenith's inspected client combines these with 25/50/25 weights when role criteria exist and 25/75 when they do not; its separate job-match display excludes structural readiness. Adopt weights only after an explicit product decision, never as an industry ATS guarantee.
- Explain keyword placement rather than just counting occurrences. Offline reference probes returned 0/25/50/75/100 for absent/skill-only/description-only/skills-plus-description/summary-plus-skills examples; hidden descriptions were excluded. Preserve truthful content and do not suggest adding unsupported experience merely to increase a score.
- Keep ignored warnings distinct from resolved warnings. The reference readiness engine stops at the first stage with issues; its percentage and stage label need not move identically. Almanet should document its own score semantics before changing existing engines.
- Count overlapping date ranges once if introducing date-based experience checks. Provide manual review for ambiguous dates and avoid implying that an inferred duration is definitive.
- Public jobs can load separately from active-resume selection. REA observed a first-page list request with newest-first ordering and page size 12. This supports separation of discovery and personalisation; do not copy the reference API or depend on it from Almanet.
- Treat anonymous demo records as labelled examples. Static source confirms dummy row definitions, while the new-resume entry prompts for sign-in. Almanet should distinguish demo and user records clearly.

Existing Almanet modules already cover several of these concepts. Reconcile current scoring paths before adding formulas or changing types. Do not transplant reference source code or treat the reference's client formulas as a recovered server implementation. The independent template selector remains a suitable first UI slice; scoring changes, persistence and production AI remain separately scoped feature work.

Remaining verification checklist before implementation claims: signed-in synthetic upload/create, source-versus-rendered parsing, edit/save/reload, score refresh, AI failure and review/apply behavior, two-job comparisons, and selectable-text PDF export. Authentication is a real dependency for this reference workflow, not a toolchain failure. No additional Codex restart is needed for CLI work; MCP tools remain absent from the current exposed inventory despite restart.

## Latest prerequisite verification

Apple Command Line Tools 27.3 installation completed and REA's formerly failing JavaScript analysis now exits successfully. See `careerzenith-sdk-repaired-evidence.json` and the companion report's latest status. The SDK blocker is resolved. Restart Codex to load its new MCP registration; CLI investigation can continue immediately. This is verification of the provider against a bootstrap artifact, not completion of the product investigation.

Live job-board inspection additionally verified the presence of search, saved-job, active-resume, experience, job-type and sorting controls. Only experience menu contents were expanded; resulting filters and rankings remain unverified. Model the independent job-discovery UI around these capabilities only after checking Almanet's existing controls; do not infer CareerZenith matching rules from these labels.

Checks for this repair/documentation pass: lint and production build passed with existing warnings. No application-source changes were made.

## Follow-up changes to evidence and prerequisites

Latest toolchain diagnostic: REA doctor verifies healthy Node and Codex registration. A Codex restart is required to load newly registered MCP tools, but will not replace missing Apple SDK files. Both installed macOS SDKs lack the header required by AE.h, so neither is a verified fallback. Apple Software Update discovery has not yet returned a repair package; SDK repair and successful REA provider verification remain prerequisites to claiming a complete investigation. No new CareerZenith behavior was verified during this SDK diagnostic pass.

Follow-up checks: `npm run lint` passed with existing warnings and `npm run build` passed, with Vite chunk-size warnings. The historical TypeScript failure below no longer reproduces in the concurrently updated workspace; no application fixes were made by this investigation.

Node compatibility has been repaired with isolated Node 24.24.0 under `~/.local/share/rea-runtime`; REA 6.9.0 launches, and its setup command successfully registered Codex MCP using that runtime. Codex needs restart/reconnect to expose those tools. Browser access now works. Actual REA static analysis remains blocked by a macOS Command Line Tools SDK compilation error (`AE/AERegistry.h` missing); see the companion report's follow-up section and retained failure bundles. Do not mark the evidence-capture phase complete.

Public template filtering has now been exercised: selecting Low Content narrows the catalogue and updates `category=low`; an unmatched text query composes `q` with that category and renders a no-results state with recovery controls. Add these requirements to the proposed picker/gallery: composable search/category state, navigation-restorable filter values, explicit no-results feedback, and clear reset actions. Reset, browser back/forward, mobile and keyboard behaviors still require verification.

The resume entry navigated to a dashboard containing records. Their origin was not established and no record was opened. Any later investigation must use a verified clean anonymous session or explicitly supplied test account with synthetic data. Current evidence cannot certify anonymous editor or scoring availability.

Repository files have concurrent user changes beyond those listed in the original report. This follow-up modified reports and saved REA failure evidence only; current application behavior should be re-inspected before implementation. Repairing Node/MCP does not establish backend deployment or proprietary algorithm recovery.

Date: 24 December 2026. Planning only; no application changes authorized by this report task. Target observations and limitations are in [the investigation report](careerzenith-rea-report.md). All specifications below are independent product proposals, not claims about CareerZenith internals.

## Recommendation

Begin with an original template preview/selection capability within the existing resume editor. The public catalogue provides a useful pattern [report E02], while Almanet already has parsing, editing, readiness feedback, and text-based export [L02–L06]. Build a coherent extension of these systems, avoiding a second resume model, score engine, or AI client.

The current repository is ahead of its AGENTS description in several places: `package.json` contains Vitest and tests exist; actual resume persistence uses Supabase; an AI Edge Function source and invocation client exist. Source code demonstrates implementation intent, not deployment status. Treat documentation/source discrepancies as decisions to resolve during the next feature phase.

## Existing architecture and integration points

| Area | Existing source | Implication |
| --- | --- | --- |
| Routing | `src/App.tsx` | HashRouter; actual job route is `/jobs`; optimisation and editor routes already exist. `/job-board` is absent in inspected definitions. Preserve route contracts. |
| Job context | `src/pages/Optimise.tsx` | Reads the selected job from Supabase and converts it with `buildAnalysisJob`. Extend the existing flow. |
| Resume storage | `src/lib/resumes.ts`, `src/lib/resume/useResumes.ts` | List/upload/delete/content update and active selection already exist. Do not replace with seed/localStorage-only records based on older phase instructions. |
| Parsing | `src/lib/resume/parseResume.ts`, `structuredResumeParser.ts`, `src/lib/extractResumeText.ts` | Reuse parsing boundaries; validate supported files before proposing another parser. |
| Scoring | `src/lib/resume/analyzeResume.ts`, `atsLogic.ts`, `atsEngine.ts` | Multiple modules exist. Editor explicitly calls readiness and job-match analysis; establish which engine each screen uses before expanding rules. |
| Editor | `src/pages/ResumeEditor.tsx`, `src/components/resume/ResumeEditorLayout.tsx` | Entry for layout choice and preview; existing local draft persistence needs preservation. |
| PDF | `src/lib/resume/pdfExport.ts` | jsPDF writes text and handles page overflow. Preserve extractable text; avoid raster-only downloads. |
| AI | `src/lib/ai.ts`, `supabase/functions/improve-resume/` | Existing authenticated function invocation and development fallback. Deployment and secrets not checked. |
| Design | `src/styles/tokens.css`, `src/lib/motion.ts`, `src/components/ui/` | Use Almanet's Apple design skill/tokens; original design and wording. |

Repository instructions restrict schema, auth, query, submit, validation, and routing edits during UI work, with limited job-feature exceptions. Template persistence, new assistant APIs, extension integration, and broader route changes need a feature-phase scope decision. This plan does not grant that authorization. No production services were queried to validate schema or RLS.

## Candidate priorities

| Candidate | Minimal useful version | Later expansion | Fit / effort / boundary |
| --- | --- | --- | --- |
| Template selection | Two original layouts and an in-editor preview; preserve text | Clone named versions, gallery, density controls | High / medium; persistence or data-shape changes require feature scope |
| Actionable feedback | Existing issue → correct editor field; explain score and rescore | Track resolved issues across versions | High / medium; scoring-rule edits are logic work |
| Targeted improvements | Review existing rewrite output before apply; show changed field | Full contextual assistant with history | High / medium; verify existing function first |
| Job matching | Clarify required/optional evidence and missing context | Saved preferences and ranked recommendations | High / medium-high; queries/ranking require feature scope |
| Resume versions | Retain source and create per-job draft | Cloud history and comparison | High / medium-high; storage/schema decision |
| Job tracker | Local, manually entered statuses and notes | Cross-device sync and reminders | Medium / medium; new data contract |
| Browser extension | Defer; start with a manually pasted job description | Separate extension with minimal permissions | Medium / high; outside SPA UI phase |
| Community additions | Evaluate existing Forums needs first | Career-specific categories | Low priority; avoid duplicating existing forums |
| Intelligence/mock interviews | Defer until demand is established | Independent assessment or mentor product | New feature/business scope; public evidence is insufficient |

Effort is a relative engineering estimate, not a schedule or a model setting. No candidate requires reproducing a proprietary CareerZenith scoring formula.

## Proposed user flows and states

### 1. Template preview and choice

Entry: existing job resume editor. Select a layout, preview the same structured content, then download or explicitly save a new version. Retain a separate source snapshot rather than silently overwriting the uploaded original. Begin with two original layouts designed for sparse and denser profiles.

Components: template picker, compact preview cards, content-preservation notice, preview area, explicit apply/cancel controls, download result messaging. Use opaque content surfaces and glass only for floating chrome. No additional public route is needed for the first version.

States: no resume, parsing, parse failure, ready, preview loading, changed layout, overflow, exporting, export failure, saved. Layout changes must not create new jobs, upload files, or invoke AI. Cancellation restores prior presentation settings.

Acceptance criteria:
- Selecting a template preserves every structured field and the source upload.
- Downloaded PDF contains selectable text in a predictable reading order.
- Dense content paginates rather than disappearing or becoming illegible.
- Empty optional sections are omitted without fabricating content.
- Keyboard selection, 44px targets, visible focus, reduced motion, dark mode, and 360px layouts work.
- Save semantics explicitly distinguish presentation choice from creating a new resume record.

### 2. Feedback → edit → reassess

Entry: existing OptimiseModal/editor. Group structural issues and job-context gaps. Each supported fix links to an editable field; a manual instruction remains available when no safe automatic action exists. Scores carry a clear explanation and a separate indication when job context is missing.

States: missing job, job loading/error, resume loading/error, no parseable content, analysis ready, issue focused, draft dirty, analysis refreshed, save failure.

Acceptance criteria:
- The same draft/job inputs produce the same deterministic result.
- Manual edits update feedback without a provider call.
- Every score has a named purpose; readiness and job match are not merged without a documented rule.
- Ignoring a warning is visibly distinct from fixing its cause.
- Missing keywords are advice to review truthful experience; they are never inserted automatically as asserted skills.
- Missing description or unreadable file yields an explicit unavailable state rather than misleading certainty.

### 3. Targeted rewrite with review

Entry: existing section-level improvement action. Submit the selected source field and relevant job context through the existing function, present a proposed revision, then require an explicit apply action. Keep a source copy for undo.

States: no context, ready, requesting, proposed change, unchanged result, applied, reverted, unavailable provider, validation error, request failure. Preserve existing text through every failure.

Acceptance criteria:
- No browser bundle contains provider credentials or relies on the development proxy in production.
- Apply changes only the selected field; a stale response cannot overwrite a newer manual edit.
- Review can reject/undo the result and retains original facts and metrics.
- New facts, employers, tools, or achievements are not introduced without source support.
- Backend deployment, authentication, timeouts, and limits are verified separately before enabling production usage.

### 4. Job matching and tracking

First improve the existing `/jobs` experience, using its current job identity and analysis adapter. An initial tracker can record status manually with explicit save/remove actions. Ranking and server synchronization are later changes.

Acceptance criteria:
- Match explanations identify supplied requirements and resume evidence.
- Absence of required context is visible; score labels do not promise interviews.
- Tracking never submits a job application or contacts a recruiter.
- A tailored draft retains its job reference without changing the master resume.

## Independent data-contract proposals

Use existing `StructuredResume`, resume row, and job types as source contracts. The following are additive planning concepts; field names are illustrative and require a separate authorized implementation review.

| Concept | Proposed fields | Storage decision |
| --- | --- | --- |
| Presentation settings | templateId, density, sectionOrder, version | In-memory first; persist only under an approved contract |
| Draft version | id, sourceResumeId, jobId?, structuredContent, revision, createdAt | Local draft first if authorized; cloud copies require schema/access review |
| Analysis snapshot | draftRevision, jobRevision, engineVersion, readiness, match, issues | Recompute locally; key caches by all relevant inputs |
| Rewrite proposal | targetField, sourceRevision, original, proposed, status | Ephemeral; minimize retained personal content |
| Tracker entry | jobId or manual job source, status, notes, resumeVersionId?, updatedAt | Explicit opt-in local prototype; future cloud contract |

Do not add another parallel `ResumeData` structure until the existing types in `src/types/job-matching.ts`, `src/types/resume.ts`, and `src/lib/resume/resumeModel.ts` are mapped. Conversion boundaries must be explicit and preserve content.

### API boundaries

No new API is necessary for a layout preview, local deterministic assessment, or client PDF export.

Existing rewrite contract, documented in the function README and client: `improve-resume` receives `{ text, keywords, jobDescription }` and returns `{ improvedText }` or an error. Reuse it before designing an assistant endpoint. The client caps normalized keyword inputs and preserves source text on failures; production availability remains unverified.

An eventual contextual assistant would need a separately designed authenticated server endpoint with bounded conversation and draft context, structured proposed edits, cancellation/staleness handling, and provider secrets. No CareerZenith endpoint, prompt, schema, or model has been recovered, and this report proposes none as fact.

## Architecture proposal

```mermaid
flowchart LR
  J[Existing Jobs flow] --> O[OptimiseModal]
  R[Existing resume hook and API] --> O
  O --> E[Existing resume editor]
  E --> T[Proposed original template picker]
  E --> A[Existing local analysis boundaries]
  E --> P[Existing text PDF exporter]
  E --> C[Existing rewrite client]
  C --> F[Supabase function deployment to verify]
  F --> V[Configured provider]
```

This diagram describes Almanet's source-backed integration points and proposed additions. It is not CareerZenith's recovered architecture.

## Privacy, dependencies, and deployment

- Resume text stays out of diagnostic logs and analytics. Send only needed text to the rewrite function and disclose that action to users.
- Existing source persists editor text and pending edits in localStorage in some flows. Do not promise ID-only local persistence for the whole product based on the hook comment. Retention, user separation, and cleanup deserve a separate approved logic review.
- Before enabling cloud versions, verify actual storage policies and access using the project's backend; local source inspection cannot certify them.
- Existing dependencies already include jsPDF, html2canvas, pdfjs-dist, mammoth, docx-preview, motion, and lucide-react. Evaluate these first; no dependency was added here.
- Preserve HashRouter, production `/Almanet/` base handling, ThemeContext, shared UI, and motion presets. Apply the apple-design skill during later UI implementation.
- Production AI requires a functioning backend with server secrets. The existing local `/llm` proxy is development infrastructure and cannot serve GitHub Pages visitors.

## Phased delivery and verification

1. **Finish evidence capture:** restore REA runtime/browser access; record public synthetic journeys and export evidence. Close unknowns without treating marketing copy as execution.
2. **Authorize the first feature slice:** agree on layout choice scope and save semantics, using the current editor route. Produce implementation changes only after that scope is requested.
3. **Template preview/export:** original layouts, content preservation, overflow and keyboard handling. Reuse existing parser/model/exporter.
4. **Feedback coherence:** trace which scoring module each surface calls; make issue navigation and explanations consistent. Treat scoring changes as a separate logic task.
5. **Rewrite review:** verify existing deployment, then improve review/apply/undo with stale response protection under feature authorization.
6. **Versions and tracking:** decide local versus cloud persistence, access policy, migration and retention before adding schema or endpoints.

For each future implementation slice: run required lint and build, add only meaningful checks for changed behavior, and exercise synthetic sparse/dense/malformed resumes, missing job context, keyboard/mobile layouts, provider failures, and text extraction from exported PDFs. Do not deploy as part of the report task.

## Open decisions and risks

- Supported Node/runtime and browser access are needed to complete actual REA scenarios.
- Template copy/version semantics require an approved persistence design; do not silently add a Supabase schema.
- Existing scoring modules may disagree; identify the active pathways before adding another engine.
- Backend resume schema and function deployment cannot be inferred from source availability.
- PDF visual fidelity, pagination and text order need direct verification; text export alone does not prove compatibility with every ATS.
- Current worktree already contains user edits in AI panels, chat, and job-search links. They were not modified for these reports.
- Known AGENTS security/logic issues remain outside this documentation task. No fixes were made or deployment claims asserted.

Best first implementation candidate: a small original template selector inside the existing editor, followed by a separate pass on feedback consistency. Extension development, new career scoring systems, and interview commerce should remain later phases.

## Checks performed for this documentation task

`npm run lint` completed successfully with warnings in existing source/skill files. `npm run build` failed in TypeScript before Vite: `customSections` is referenced but absent from `StructuredResume`, at `src/lib/resume/atsEngine.test.ts:309` and `src/lib/resume/atsEngine.ts:176`, `177`, `431`, `432`, `579`. The seven reported errors concern existing application/test code. They were documented rather than fixed because the current request explicitly limits changes to reports and prohibits application-source edits. No functional or deployment checks were claimed.
