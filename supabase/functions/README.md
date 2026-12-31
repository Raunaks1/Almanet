# Supabase Edge Functions

## `improve-resume`

Rewrites selected resume text for clarity. The description toolbar sends
`{ mode: "description", text, keywords: [] }`. ATS rewrites can also supply job context. The provider key is stored as a Supabase secret and only
ever used inside the function.

### Deploy

```bash
# once per machine
npm install -g supabase
supabase login
supabase link --project-ref <project-ref>

# deploy the function
supabase functions deploy improve-resume
```

### Configure the provider

Set **one** of the two keys:

```bash
supabase secrets set OPENAI_API_KEY=sk-...
# or
supabase secrets set GEMINI_API_KEY=...
```

Optional overrides:

```bash
supabase secrets set OPENAI_MODEL=gpt-4o-mini
supabase secrets set OPENAI_BASE_URL=https://api.openai.com/v1
supabase secrets set GEMINI_MODEL=gemini-2.5-flash
```

The same values can be set in the Supabase dashboard under
**Project Settings → Edge Functions → Secrets**, so the CLI is optional.

### Behaviour

- `POST` JSON `{ text, keywords, jobDescription }` → `{ improvedText }`.
- Validation errors return `400`, provider/config failures return `502`/`503`,
  always as `{ error: string }`.
- The model is instructed to preserve every fact and metric, keep the original
  bullet/paragraph structure, and return only the rewritten text.
- The frontend (`src/lib/ai.ts`) falls back to the original text and shows a
  toast whenever the function fails, so a missing deployment never breaks the
  editor.
