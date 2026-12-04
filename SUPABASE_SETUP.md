# Supabase setup — ID document verification

This project keeps **no migrations in the repo**. The Postgres schema, storage
buckets, and RLS policies live only in the Supabase dashboard, so the ID
verification flow needs a one-time manual setup.

Run the steps below in **Supabase Dashboard → SQL Editor** (all SQL is
idempotent — safe to run twice). Project: `xwlmjfcvszqfpfucrohs`.

**What the app expects**

| Thing | Value |
| --- | --- |
| Bucket | `id-documents` (private) |
| Column | `public.profiles.id_document_url` (`text`, nullable) |
| Stored value | The storage **object path**, e.g. `<user-id>/1712345678901-id.pdf` — never a public URL |
| Object path format | `${userId}/${timestamp}-id.${ext}` |
| Max file size | 10 MB, enforced in the app and by the bucket |
| Allowed types | `application/pdf`, `image/jpeg`, `image/png`, `image/webp` |

---

## Step 1 — Add the column

```sql
alter table public.profiles
  add column if not exists id_document_url text;

comment on column public.profiles.id_document_url is
  'Storage object path in the private id-documents bucket. Never a public URL.';
```

> **Already added a differently named column?**
> If you previously created `id_document` or `id_document_path`, rename it
> instead of adding a second column:
>
> ```sql
> alter table public.profiles rename column id_document to id_document_url;
> -- or: alter table public.profiles rename column id_document_path to id_document_url;
> ```
>
> **The column name says `_url`, but the app stores a storage path** (not a
> public URL). The name is kept for compatibility with the dashboard setup;
> `createSignedUrl()` turns the path into a short-lived URL at view time.

---

## Step 2 — Create the private bucket

### Option A — Dashboard UI (recommended)

1. Go to **Storage** in the left sidebar.
2. Click **New bucket**.
3. Name: `id-documents`.
4. **Public bucket: OFF** (leave unchecked — the bucket must be private).
5. Optional but recommended: set **File size limit** to `10 MB` and
   **Allowed MIME types** to `application/pdf, image/jpeg, image/png, image/webp`.
6. Click **Create bucket**.

### Option B — SQL

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'id-documents',
  'id-documents',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 10485760,
      allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
```

---

## Step 3 — Storage RLS policies

RLS is enabled by default on `storage.objects`. Without policies, every upload
and every signed URL fails. Run all of the following.

```sql
-- ---------------------------------------------------------------------------
-- Members: upload only into their own folder  (<uid>/<timestamp>-id.<ext>)
-- ---------------------------------------------------------------------------
drop policy if exists "id_docs_member_insert" on storage.objects;
create policy "id_docs_member_insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'id-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- ---------------------------------------------------------------------------
-- Members: read their own document (needed to sign their own URL)
-- ---------------------------------------------------------------------------
drop policy if exists "id_docs_member_select" on storage.objects;
create policy "id_docs_member_select"
on storage.objects for select to authenticated
using (
  bucket_id = 'id-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- ---------------------------------------------------------------------------
-- Admins: read EVERY document in the bucket.
-- This is what lets AdminDashboard.createSignedUrl() sign another member's
-- file. The app also re-checks the viewer's role before calling it.
-- ---------------------------------------------------------------------------
drop policy if exists "id_docs_admin_select" on storage.objects;
create policy "id_docs_admin_select"
on storage.objects for select to authenticated
using (
  bucket_id = 'id-documents'
  and exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.user_type = 'admin'
  )
);

-- ---------------------------------------------------------------------------
-- Optional: let members delete their own objects (e.g. when replacing a file
-- or cleaning up an upload whose profile update failed).
-- ---------------------------------------------------------------------------
drop policy if exists "id_docs_member_delete" on storage.objects;
create policy "id_docs_member_delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'id-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);
```

**Why no UPDATE policy?** The app uploads each file to a unique timestamped
path with `upsert: false`, so it never overwrites an object. If you ever switch
to `upsert: true`, add an `UPDATE` policy with the same `WITH CHECK` expression
as the insert policy.

---

## Step 4 — Confirm `profiles` RLS

The member writes the path back with an `UPDATE` on their own row, and the
admin dashboard reads the candidate's row. Both must be permitted.

Inspect the existing policies:

```sql
select policyname, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'profiles'
order by cmd, policyname;
```

You need, at minimum:

- `UPDATE` for `authenticated` where `auth.uid() = id` (members saving their own path).
- `SELECT` for `authenticated` where `auth.uid() = id` **or** the viewer is an admin
  (admins listing pending members).

Profile editing already works in this project, so these are most likely in
place. If members can edit their profile but the path never saves, the `UPDATE`
policy is the thing to check.

---

## Step 5 — Verify the setup

1. **Column exists**

   ```sql
   select column_name, data_type
   from information_schema.columns
   where table_schema = 'public'
     and table_name = 'profiles'
     and column_name = 'id_document_url';
   ```

2. **Bucket is private**

   ```sql
   select id, name, public, file_size_limit
   from storage.buckets
   where id = 'id-documents';
   ```

   `public` must be `false`.

3. **Policies exist**

   ```sql
   select policyname, cmd
   from pg_policies
   where schemaname = 'storage' and tablename = 'objects'
   order by policyname;
   ```

4. **End-to-end in the app**

   - Sign in as a pending member → the dashboard banner says
     “Upload your ID document to get verified.” → upload a PDF/JPG.
   - The banner switches to “Your account is pending verification.”
   - Check the row:
     ```sql
     select id, email, verification_status, id_document_url
     from public.profiles
     where email = 'member@example.com';
     ```
     `id_document_url` should be `<uuid>/<timestamp>-id.pdf`.
   - Storage → `id-documents` → the `<uuid>/` folder contains the file.
   - Sign in as an admin → `/admin` → **View document** opens the file in a new
     tab via a 60-second signed URL.
   - Sign in as a non-admin → `/admin` → the control reads **Restricted**.

---

## Troubleshooting

| Message / symptom | Cause | Fix |
| --- | --- | --- |
| “The ID documents bucket is not set up yet.” | Bucket missing | Step 2 |
| “No permission to view this document.” | Admin `SELECT` policy missing, or the signed-in account is not `user_type = 'admin'` | Step 3 + check the profile row |
| `new row violates row-level security policy` on upload | Insert policy missing, or the path’s first folder is not the user id | Step 3 |
| `column profiles.id_document_url does not exist` | Column missing | Step 1 |
| `Could not find the 'id_document_url' column ... in the schema cache` | PostgREST cache is stale | `notify pgrst, 'reload schema';` then retry |
| Upload succeeds but the admin still sees “No ID uploaded” | The profile `UPDATE` failed (column or RLS), or the admin page is stale | Check Step 1/Step 4, then reload `/admin` |
| Signed URL returns 400/403 | No `SELECT` permission on the object | Step 3 |
| A failed save leaves an orphan file in storage | Upload succeeded, profile update did not | Delete it in Storage, or add the optional delete policy and retry |

---

## Security notes

- **Keep the bucket private.** Signed URLs are the only way to read a document;
  they expire after 60 seconds and are generated only after the app confirms
  the viewer is an admin.
- The app never stores or logs a signed URL — it is opened immediately and the
  fallback link is dropped from memory after 60 seconds.
- Members can only write inside their own `<uid>/` folder.
- `id_document_url` is a **path**, not a URL. Do not store public URLs there;
  a public URL would defeat the private bucket.
