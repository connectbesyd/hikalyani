# Hosting Hello Kalyani on free tiers

This guide puts the app on the internet for free: a pilot you can show the public. It is honest about what
the free tiers can and cannot do. Screens and button names at these services change now and then; the
ideas and the settings below stay the same.

## What you get

| Part | Service | Free limit that matters |
|---|---|---|
| Web app | Cloudflare Pages | unlimited bandwidth |
| API | Render, free web service (Docker) | sleeps after 15 minutes without traffic |
| Database | Supabase, free Postgres | 500 MB; pauses after 7 days with no database activity |
| Photos | Cloudflare R2 | 10 GB, no charge for viewing them |
| Sign-in | Google sign-in | free, no limit worth worrying about |
| Keep the API awake, and alerts | UptimeRobot, free | a check every 5 minutes |

The only thing that costs money is the domain name (about ₹800 to ₹1,200 a year). Everything else is free.

## Is it scalable and reliable on free tiers? The honest answer

**Good for a pilot and early public use. Not yet something to promise paying customers.**

What is solid now:
- Sessions, Google sign-in state, replies and payments are all stored in the database, so an
  API restart loses nothing.
- Photos live in R2, so deploys never delete them.
- A dropped database connection (a free database sleeping) is logged and retried, and does not crash the API.
- Payments are checked on the server, and replies are replaced rather than doubled.
- The API refuses to start in production if photos, Google sign-in or the database are missing, so a bad setup fails
  loudly instead of quietly.

What the free tiers cannot give you:
- **Cold starts.** The API sleeps when idle. UptimeRobot (step 7) keeps it awake, but a restart or deploy
  still means about a minute of waiting.
- **Slow photo uploads.** The free API has a small share of a CPU, so resizing a big photo can take several
  seconds.
- **Google accounts only.** People sign in with Google. Anyone without a Google account cannot host.
- **No backups.** Supabase free keeps none. Step 11 gives you a weekly backup.
- **Pausing.** Supabase pauses a free project after 7 days without database activity. The API's photo clean-up
  queries the database every 6 hours, which counts as activity. If the project ever pauses, press Restore in Supabase.
- **No uptime promise** from any of the services.

How far one free server goes: roughly a few hundred hosts and a few thousand guest page views a day. That is
a guess from the limits above, not a measured number.

When to move up (about $30 to $40 a month): paying customers, or any
downtime that costs you money. Then: Render Starter (always on), Supabase Pro (daily backups, never pauses).
The app runs as **one** server. Running several needs a shared store for the rate limits first, so do not
add instances without that change.

## Before you start

You need accounts at: GitHub, Supabase, Cloudflare, Render, Google Cloud (for sign-in) and UptimeRobot. A domain is
optional at first (the free pages.dev address works). Optional now: Razorpay (payments).

Keep a private note with every secret you create below. Never put them in GitHub.

## Step 1: the code on GitHub

1. Create a **private** repository and push this project to it.
3. The folder `apps/api` has a `Dockerfile`, and `apps/web` has the web app.

## Step 2: the database (Supabase)

1. Sign up at supabase.com and click **New project**.
   - Name: `hellokalyani`
   - Database password: click **Generate a password** and save it in your private note.
   - Region: **Southeast Asia (Singapore)**, next to the API on Render.
2. When the project is ready, click **Connect** at the top of the project page.
3. Choose **Session pooler**. Not "Direct connection" (free Render cannot reach it) and not "Transaction pooler".
   Copy the URI. It looks like
   `postgresql://postgres.<project-ref>:[YOUR-PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres`
4. Replace `[YOUR-PASSWORD]` with your database password, without the square brackets. If the password has
   characters such as `@ # / ?`, reset it to one with only letters and digits, or the address breaks.
5. Add this to the end: `?uselibpqcompat=true&sslmode=require`. It keeps the connection encrypted; plain
   `sslmode=require` makes this app reject Supabase's certificate. The whole line is your `DATABASE_URL`.
6. Nothing else to do: the API creates its tables the first time it starts. Do not create tables in Supabase's
   Table Editor.

## Step 3: photo storage (Cloudflare R2)

1. In Cloudflare, open R2 and create a bucket named for example `hellokalyani-photos`. Keep it **private**.
2. Create an API token with read and write access to that bucket. Copy the Access Key ID and Secret.
3. Copy your account's S3 endpoint: `https://<account-id>.r2.cloudflarestorage.com`.

## Step 4: the API (Render)

1. In Render, choose New, then Web Service, and connect the GitHub repository.
2. Settings:
   - Runtime: **Docker**
   - Root directory: `apps/api`
   - Region: **Singapore**
   - Instance type: **Free**
   - Health check path: `/api/health`
3. Add these environment variables:

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | from step 2 |
| `WEB_ORIGIN` | your site, for example `https://yourdomain.com` (use the `pages.dev` address first if you wish) |
| `ADMIN_EMAILS` | your own email address |
| `STORAGE_DRIVER` | `s3` |
| `S3_BUCKET` | your bucket name |
| `S3_ENDPOINT` | from step 3 |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | from step 3 |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | leave out for now: added in step 6 |
| `TRUST_PROXY` | `2` (the default; see Troubleshooting if rate limits look wrong) |

   Do **not** set `OTP_DEV_ECHO`.
4. Deploy. The first deploy takes a few minutes. Open `https://<your-service>.onrender.com/api/health`: it
   should answer `{"status":"ok"}`.

## Step 5: the web app (Cloudflare Pages)

1. In Cloudflare, create a Pages project from the same GitHub repository.
2. Settings:
   - Root directory: `apps/web`
   - Build command: `npm run build`
   - Output directory: `dist`
3. Under Settings, Variables and Secrets, add for Production: `API_ORIGIN` = your Render address, with no slash
   at the end, for example `https://hellokalyani-api.onrender.com`, and `NODE_VERSION` = `24` (the build needs it).
4. Deploy. Open the Pages address: the front page loads. Sign-in comes in step 6.

The web app talks to the API only through its own address (`/api/...`). A small function in
`apps/web/functions/api/[[path]].ts` forwards those calls to Render and passes the visitor's real address, and
`apps/web/functions/[slug].ts` gives invitation links their WhatsApp preview (title, photo, date).

## Step 6: connect Google sign-in

Do this once the site is online (steps 4 and 5), because Google needs the site's address. Until then the
site works for guests, but nobody can sign in. People sign in with their Google account only.

1. Open Google Cloud Console and create a project, for example `Hello Kalyani`.
2. Go to APIs & Services, then **OAuth consent screen**. Choose **External**, fill in the app name, your support
   email and your site address, and save. Add the scopes **email** and **profile** only (no other scopes, so no
   Google review is needed).
3. **Publish the app** (Publishing status: In production). While it is in Testing, only the test users you list can
   sign in.
4. Go to **Credentials**, Create credentials, **OAuth client ID**, type **Web application**.
5. Authorised redirect URIs: add `https://<your-site>/api/auth/oidc/google/callback` (your pages.dev address now,
   your own domain later; you can list both). For local testing also add
   `http://localhost:5173/api/auth/oidc/google/callback`.
6. Copy the **Client ID** and **Client secret**.
7. In Render, add them as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and redeploy.
8. Open your site and press **Continue with Google**. Your first sign-in creates your account; with your email in
   `ADMIN_EMAILS` it is also the admin account.

## Step 7: keep the API awake (UptimeRobot)

1. Add a monitor: type HTTP(s), URL `https://<your-service>.onrender.com/api/health`, interval 5 minutes.
2. Add your email for alerts.

This stops the free API from sleeping and also tells you when it is down.

## Step 8: your domain

1. In Cloudflare Pages, add your custom domain to the project.
2. Set `WEB_ORIGIN` on Render to that domain and redeploy.
3. Add `https://yourdomain.com/api/auth/oidc/google/callback` to the redirect URIs in Google Cloud (step 6).

## Step 9: payments (optional now)

Keep Razorpay in **test mode** while you pilot. To take real money you need Razorpay business verification.
Then add the live `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and the webhook:
- URL: `https://yourdomain.com/api/payments/webhook`
- Events: `payment.captured`, `refund.processed`
- Put its secret in `RAZORPAY_WEBHOOK_SECRET`.

With no Razorpay keys set, publishing is free.

## Step 10: check everything before you tell anyone

- [ ] Sign in with Google, from a phone and a computer.
- [ ] Create an event, upload a main photo, and publish it.
- [ ] In Render, press Manual Deploy. After it restarts, the photo is still there.
- [ ] Open the invitation link on your phone, reply, and see the reply on the host's Replies page.
- [ ] Download the printable card PDF.
- [ ] Open the Privacy, Terms, Refunds and Contact pages. Fill in `apps/web/src/legal/company.ts` first.
- [ ] If payments are on: pay with a test card, and check the webhook shows a successful delivery.
- [ ] Delete test accounts and events.

## Step 11: backups

Supabase free keeps no backups, so make your own copy every week.

1. Install PostgreSQL's command-line tools on your computer.
2. Run (use your `DATABASE_URL` without the part after `?`):
   `pg_dump "<DATABASE_URL>" --format=custom --file=backup-YYYY-MM-DD.dump`
3. Keep the file somewhere safe, away from your computer, for example in another R2 bucket.
4. Once, test that you can restore it into an empty database: `pg_restore --dbname="<new url>" backup.dump`.
5. Photos live in R2. If they matter, copy the bucket to a second bucket now and then.

## Step 12: after launch

- UptimeRobot tells you when the site is down.
- In Render, open Logs to see errors.
- Check the Supabase and R2 dashboards monthly to see how close you are to the limits.
- Never paste secrets into chat, tickets or GitHub. If one leaks, replace it at the service and in Render.

## Alternative for the API: Google Cloud Run

Cloud Run also has a free allowance. It scales to zero, so a cold start takes a few seconds instead of a minute,
and it needs a Google Cloud account with a card on file. The same Docker image works. From `apps/api`:

```
gcloud run deploy hellokalyani-api --source . --region asia-south1 \
  --allow-unauthenticated --min-instances 0 --max-instances 1 \
  --set-env-vars NODE_ENV=production,STORAGE_DRIVER=s3 ...
```

Add the same variables as in step 4 (use `--set-secrets` for the secrets). Keep **max instances at 1**.
Do not set minimum instances above 0: an always-on instance is not free.

## Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| API will not start | Read the first error in Render Logs. It names the missing setting (for example `GOOGLE_CLIENT_ID`). |
| Google says "redirect_uri_mismatch" | The callback address in Google Cloud must match the site exactly, with https and /api/auth/oidc/google/callback. |
| Google says the app is in testing | Publish the consent screen (step 6, point 3). |
| API log says "self-signed certificate" or "ENETUNREACH" | Use the Session pooler address, ending with `?uselibpqcompat=true&sslmode=require` (step 2). |
| Photos upload but do not show | Wrong `S3_ENDPOINT` or token permissions. Check Logs. |
| Sign-in works but you are signed out on the next page | `WEB_ORIGIN` does not match the address in the browser. Make them identical, with `https`. |
| Many visitors get "too many requests" | `TRUST_PROXY` is too low, so everyone looks like one visitor. Try `3`. If someone can dodge the limits by sending their own `X-Forwarded-For`, it is too high. |
| First page load takes a minute | The API was asleep. Check that the UptimeRobot monitor is running. |
| Payment succeeds but the event stays locked | The webhook is not reaching the API. Check the delivery log in the Razorpay dashboard and the webhook secret. |
