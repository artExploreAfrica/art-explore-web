# Art Explore — Deployment Guide

This document covers provisioning the three external services (PostgreSQL, AWS S3, Upstash Redis) and deploying the API to production.

---

## 1. Environment Variables

The app validates every variable at startup via Zod ([`src/config/env.ts`](../src/config/env.ts)). A missing or malformed value crashes the process with a clear message — there is no silent fallback. Provide all keys from [`.env.example`](../.env.example).

Generate strong JWT secrets, e.g.:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
Use **different** values for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`.

---

## 2. PostgreSQL

Any PostgreSQL 14+ instance works (Neon, Supabase, RDS, Railway, or self-hosted).

1. Create a database, e.g. `art_explore`.
2. Set `DATABASE_URL`:
   ```
   postgresql://USER:PASSWORD@HOST:5432/art_explore?schema=public
   ```
   For managed providers that require TLS, append `&sslmode=require`.
3. Apply the schema. The initial migration is committed under
   [`prisma/migrations/`](../prisma/migrations), so this just runs it:
   ```bash
   # Production: apply committed migrations without prompting
   npx prisma migrate deploy

   # Local dev: apply committed migrations (and pick up future schema changes)
   npx prisma migrate dev
   ```
4. Seed the default Super Admin (and galleries if `prisma/data/galleries.json` is present):
   ```bash
   npm run seed
   ```

The Prisma client is a singleton ([`src/config/db.ts`](../src/config/db.ts)); do not instantiate `PrismaClient` elsewhere.

---

## 3. AWS S3 (gallery images)

1. **Create a bucket** in your chosen region (e.g. `art-explore-db-images`, `eu-north-1`).
2. **IAM user/policy** with least-privilege access to that bucket:
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject", "s3:ListBucket"],
      "Resource": [
        "arn:aws:s3:::art-explore-db-images",
        "arn:aws:s3:::art-explore-db-images/*"
      ]
    }
  ]
}
```
3. **Public read** for uploaded images: either enable a bucket policy that allows
   `s3:GetObject` on `*`, or front the bucket with CloudFront. Uploaded objects are
   returned as `https://<bucket>.s3.<region>.amazonaws.com/<key>`
   ([`src/utils/s3Uploader.ts`](../src/utils/s3Uploader.ts)).
4. Set `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET_NAME`.

Images are stored under `institutions/{institutionId}/{uuid}.{ext}`. Uploads are
in-memory (multer) with a 5 MB limit and restricted to JPEG/PNG/WEBP/GIF.

---

## 4. Upstash Redis

Used for refresh-token storage, short-lived response caching, password-reset
tokens, and auth endpoint rate-limit state.

1. Create a Redis database at [upstash.com](https://upstash.com).
2. Copy the **REST** URL and token (not the `redis://` URL).
3. Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

| Key pattern | Purpose | TTL |
|---|---|---|
| `refresh:{userId}` | Hashed refresh token | 7 days |
| `cache:institutions:*` | Public list/map cache | 60s |
| `reset:{sha256}` | Password-reset token | 1 hour |
| rate-limit keys | Auth endpoint rate limiting | per limiter |

Caches are invalidated automatically on any admin write that can change a public
payload (institutions, tags, sub-categories, exhibitions).

---

## 5. Build & Run in Production

CI (GitHub Actions) runs typecheck, lint, and tests only. **Production deploy is
manual** — there is no automated SSH/pm2 pipeline yet.

```bash
# On the server (after git pull)
npm ci
npm run build          # compiles to dist/
npm run prisma:deploy  # apply committed migrations
npm run data:migrate   # apply pending run-once data migrations
npm run seed           # first deploy only (idempotent)
npm start              # or: pm2 restart art-explore-api
```

### Data migrations (run once per database)
Data fixes that production needs — a new tag list, merged duplicates — go in
`src/dataMigrations/index.ts`, not in a script someone has to remember to run on
the server. The CD pipeline runs `npm run data:migrate` after `prisma:deploy`
and before the restart; each migration runs once and is recorded in the
`DataMigration` table, so later deploys skip it. Running these on every deploy
would be wrong, since they set up data the admin then owns. Preview with
`npm run data:migrate:dry`. Append new entries only; never rename one that has
shipped.

Set `NODE_ENV=production` so stack traces are never returned in error responses.
`ALLOWED_ORIGINS` is **required** in production (boot fails if empty).

### Process management
Run under a process manager (PM2, systemd) or a container. The server handles
`SIGINT`/`SIGTERM` for graceful shutdown (closes HTTP + Prisma).

### Health check
`GET /health` returns `{ success, data: { status: "ok", uptime } }` — wire this to
your platform's health probe.

### Reverse proxy
Terminate TLS at a proxy (Nginx, ALB, Cloudflare) and forward to the app port.
The app sets `trust proxy = 1` so per-IP rate limiting sees the real client
address — ensure exactly one proxy hop forwards `X-Forwarded-For`.

### CORS & rate limiting
Set `ALLOWED_ORIGINS` to a comma-separated list of frontend domains. In
`NODE_ENV=production` an empty allowlist crashes boot. Auth endpoints
(`/api/v1/auth/*`) are rate limited to 20 requests per IP per 15 minutes.
The limiter is backed by Upstash Redis so limit state survives restarts.

### Scheduled job — `hasExhibition` refresh
`Institution.hasExhibition` is recomputed on every exhibition write, but the rule
includes "has not finished yet". An exhibition ending produces no write, so the
flag would stay `true` forever without a sweep. Install a daily cron:

```cron
5 0 * * *  cd /srv/art-explore && npm run recompute:exhibitions >> /var/log/art-explore-exhibitions.log 2>&1
```

Preview what it would change without writing: `npm run recompute:exhibitions:dry`.
The job invalidates the Redis institution cache when it changes anything.

---

## 6. Website hosting (S3 + CloudFront)

The website and the admin panel are one single-page app: `frontend/dist` is
uploaded to the private S3 bucket `art-explore-frontend` and served through
CloudFront at `artexplore.africa` and `admin.artexplore.africa`. The API is a
separate server (`api.artexplore.africa`) and is not behind this distribution.

**Deploys** (`.github/workflows/cd.yml`) upload the new `assets/` first, then
`index.html` with `Cache-Control: no-cache` (browsers check for a new version on
every visit), then remove files from earlier builds, then invalidate CloudFront.
Files in `assets/` have a content hash in their names and are cached for a year.

### Refresh and shared links: the CloudFront error rule

There is only one page file, `index.html`; the app draws `/exhibitions`,
`/galleries/<id>`, `/admin/...` and every other page in the browser. Without the
rule below, opening or refreshing any address other than `/` asks S3 for a file
that does not exist, and the private bucket answers **403 AccessDenied**. The rule
is set in the AWS console; nothing in this repository controls it.

**Who:** someone who can edit CloudFront distributions in the Art Explore AWS
account. It takes about 5 minutes and needs no code change or redeploy.

1. Sign in to the AWS console and open **CloudFront → Distributions**.
2. Find the distribution whose **Alternate domain names** include
   `artexplore.africa`, and check that its origin is the
   `art-explore-frontend` bucket. Its ID is also the `CLOUDFRONT_DISTRIBUTION_ID`
   secret in GitHub (Settings → Secrets and variables → Actions). If
   `admin.artexplore.africa` is on a different distribution, repeat these steps
   for that one too.
3. Open the distribution and go to the **Error pages** tab.
4. Click **Create custom error response** and fill in:
   - **HTTP error code:** `403: Forbidden`
   - **Error caching minimum TTL:** `10`
   - **Customize error response:** Yes
   - **Response page path:** `/index.html`
   - **HTTP Response code:** `200: OK`

   Then click **Create custom error response**.
5. Do step 4 again with **HTTP error code** `404: Not Found` and everything
   else the same.
6. On the **General** tab, wait until **Last modified** shows a date instead of
   *Deploying* (a few minutes).

**Check it worked:** open each of these directly in a new browser tab; each should
show the site, not an XML "AccessDenied" page:

- https://artexplore.africa/exhibitions
- https://artexplore.africa/galleries
- https://admin.artexplore.africa/admin/institutions

Or from a terminal: `curl -sI https://artexplore.africa/exhibitions` should
start with `HTTP/2 200` and show `content-type: text/html`.

**Side effect:** with this rule, a file that genuinely does not exist (a mistyped
image path, say) also returns the app's page with status 200 rather than an
error. The site does not depend on those errors. If that ever matters, replace
the two error responses with a CloudFront Function on *viewer request* that
rewrites addresses without a file extension to `/index.html`.

**To undo:** delete the two custom error responses on the **Error pages** tab.

---

## 7. Pre-launch Checklist

- [ ] All env vars set; app boots without env errors
- [ ] `npx prisma migrate deploy` applied cleanly
- [ ] Super Admin seeded; password rotated from the seed default
- [ ] S3 upload verified end-to-end (image URL resolves publicly)
- [ ] Redis reachable; login creates `refresh:{userId}`, logout deletes it
- [ ] `NODE_ENV=production`
- [ ] `ALLOWED_ORIGINS` set to the frontend domain(s)
- [ ] Swagger reachable (or intentionally disabled) at `/api-docs`
- [ ] Daily `recompute:exhibitions` cron installed (see §5)
