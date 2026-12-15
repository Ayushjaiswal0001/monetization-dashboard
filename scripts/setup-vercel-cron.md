# Hybrid cron setup

## Schedule split

Vercel Hobby supports up to 100 configured cron entries per project, but each Hobby cron entry can run only once per day. Keep weekly planning on Vercel and run the higher-frequency jobs with GitHub Actions.

| Workflow | Endpoint | Schedule |
|---|---|---|
| Vercel Cron | `/api/cron/weekly` | `0 6 * * 0` |
| `cron-schedule.yml` | `/api/cron/schedule` | `*/30 * * * *` |
| `cron-analytics.yml` | `/api/cron/analytics` | `0 * * * *` |
| `cron-viral.yml` | `/api/cron/viral` | `0 */2 * * *` |

GitHub interprets workflow schedules in UTC. Runs can be delayed, and scheduled workflows run from the repository's default branch.

## Add the shared authorization secret

All four cron routes require a bearer token configured as `CRON_SECRET`. Vercel uses it to authorize the weekly request. GitHub Actions uses the same value for the other three endpoints.

Generate a random value in a local PowerShell window:

```powershell
node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))'
```

Keep the value private. Do not append it to an endpoint URL or paste it into chat.

### Vercel

1. Open **Vercel → Project → Settings → Environment Variables**.
2. Create `CRON_SECRET`, paste the generated value, and select **Production**.
3. Save. A production deployment is needed for changed environment variables to take effect.

### GitHub

1. Open **GitHub → Repository → Settings → Secrets and variables → Actions**.
2. Choose **New repository secret**.
3. Set the name to `CRON_SECRET` and paste the same value.

## Deploy

Commit the updated cron handlers and all three workflow files to the GitHub repository's default branch. Then, from the Vercel-linked project folder, run:

```powershell
vercel --prod
```

Find the GitHub workflows in the repository's **Actions** tab. Find the Vercel weekly job under **Project → Functions → Cron Jobs**.

Each workflow includes `workflow_dispatch`. Running one manually performs its real task immediately.
