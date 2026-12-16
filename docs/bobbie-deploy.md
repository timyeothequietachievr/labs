# Bobbie tribute — deploy notes

Private repo: `timyeothequietachievr/bobbie-tribute`  
App path: `/bobbie` (root redirects there on this project).

## Env (Vercel)

Required for comments:

- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

Optional media (R2 / CDN):

- `NEXT_PUBLIC_BOBBIE_MEDIA_BASE` — public base URL for photos/audio (no trailing slash)
- `NEXT_PUBLIC_BOBBIE_MANIFEST_URL` — optional remote `manifest.json`

## Media / R2

Photo and audio binaries are **not** in git (see `.gitignore` under `public/bobbie/samples`).

Without R2 (or another host) and `NEXT_PUBLIC_BOBBIE_MEDIA_BASE`:

- Local: samples on disk under `public/bobbie/samples/` work.
- Vercel preview/production: collage/audio **will not show** until media is uploaded to a private/public bucket and the env base (or signed URLs) is wired.

Production needs R2 (or equivalent) before Squarespace goes live. Signed URLs can come later if the bucket stays private.

## Squarespace CNAME

Point the Squarespace custom domain CNAME to:

- `cname.vercel-dns.com`

(or the project-specific target shown under Vercel → Project → Domains after you add the domain).
