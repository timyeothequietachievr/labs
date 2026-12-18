# Bobbie tribute — deploy notes

Private repo: https://github.com/timyeothequietachievr/bobbie-tribute  
Vercel project: `bobbie-tribute`  
Production: https://bobbie-tribute.vercel.app/bobbie  
App path: `/bobbie` (Vercel route redirects `/` → `/bobbie`).

## Env (Vercel)

Required for comments:

- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

Comment email notifications (Resend, after each successful insert):

- `RESEND_API_KEY` — same Quiet Achiever Resend account as newsletter
- `BOBBIE_NOTIFY_EMAIL` — default `bobbietribute@thequietachievr.com`
- `BOBBIE_NOTIFY_FROM` — default `Bobbie Tribute <bobbietribute@thequietachievr.com>`
- Local: [`.env.local`](file:///Users/ymmit/Projects/labs/.env.local)

### Bot protection (light)

- **Honeypot** field `website` on Leave a comment (hidden); filled bots get a fake 201 and no insert
- **Rate limit** ~5 POSTs / IP / 10 minutes (in-memory, best-effort on Vercel)
- Later option: Cloudflare Turnstile on the form without changing the rest of the flow

Media (set on project):

- `NEXT_PUBLIC_BOBBIE_MEDIA_BASE` = `https://bobbie-media.tim-e9e.workers.dev/samples`
- `CLOUDFLARE_ACCOUNT_ID` = `e9e84154e058d46a8674d840156f6e06`
- `R2_BUCKET` = `bobbie-tribute`

Optional later:

- `NEXT_PUBLIC_BOBBIE_MANIFEST_URL`
- `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_ENDPOINT` — for server-signed URLs or CLI uploads of the full-quality ambient track

## Media / R2

Bucket **`bobbie-tribute`** is **private** (no public `r2.dev`). Objects live under prefix `samples/`.

A Worker `bobbie-media` binds that bucket and serves `GET /samples/*` with CORS — that is the public media origin used by Vercel. Binaries are **not** in git.

### Upload status

Manifest **v7**: 227 items (154 videos / 73 stills). Objects under `samples/` include stills, Live Photo clips+posters, `manifest.json`, ambient. Latest batch: 148 muted MP4s (`clip-07`–`clip-154`) + posters uploaded Dec 2026.

Ambient on R2 is a **64 kbps AAC** copy. The local Tim-edited `ambient.m4a` (~3.9 MB) exceeded the Cloudflare MCP upload size cap; Wrangler was not logged in and `.env.local` had no R2 S3 keys. To replace with the full local file:

1. Put R2 API token keys in [`.env.local`](file:///Users/ymmit/Projects/labs/.env.local), or run `npx wrangler login` (Node ≥ 22), then
2. `npx wrangler r2 object put bobbie-tribute/samples/audio/ambient.m4a --file=public/bobbie/samples/audio/ambient.m4a --remote`

## Squarespace CNAME

Point the Squarespace custom domain CNAME to:

- `cname.vercel-dns.com`

(or the project-specific target under Vercel → Project → Domains after you add the domain).
