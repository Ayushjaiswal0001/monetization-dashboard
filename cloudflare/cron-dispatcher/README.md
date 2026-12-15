# Free scheduled dispatcher

This Cloudflare Worker only calls the dashboard's protected cron APIs. It does not generate media or publish by itself; Instagram publishing still requires a queued Reel with a public video URL and caption.

## Deploy

First deploy the Vercel application so `/api/cron/publish` exists. A no-auth request to that route should return `401`, not `404`.

From this directory, authenticate Wrangler, add the same `CRON_SECRET` configured in Vercel, then deploy:

```powershell
npx wrangler login
npx wrangler secret put CRON_SECRET
npx wrangler deploy
```

Do not put the secret in `wrangler.toml` or commit it. Cron Triggers use UTC.

## Schedules

| Endpoint | UTC schedule |
| --- | --- |
| `/api/cron/publish` | Every 5 minutes |
| `/api/cron/analytics` | Hourly at minute 17 |
| `/api/cron/schedule` | At minutes 7 and 37 |
| `/api/cron/viral` | Every two hours at minute 43 |

Each invocation retries a failed HTTP request up to three times and logs only the job name, HTTP status, and safe error code. It never logs authorization headers or response bodies.

After this Worker is deployed and verified, remove the matching `schedule` triggers from GitHub Actions to prevent duplicate runs. Keep `workflow_dispatch` so jobs can still be started manually. Keep the weekly Vercel cron.

The Cloudflare Free plan has daily request and per-invocation CPU limits. This dispatcher performs only a small amount of routing; the work runs in the existing Vercel API functions. Free services and third-party APIs can still have outages, so this is not a 100% uptime guarantee.
