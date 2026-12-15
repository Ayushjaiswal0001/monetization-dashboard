# Cron scheduling setup

Vercel Hobby supports up to 100 configured cron entries per project, but each cron entry can run only once per day. The every-30-minute, hourly, and every-two-hours jobs run through GitHub Actions; Vercel retains weekly planning.

| Scheduler | Endpoint | Schedule |
|---|---|---|
| Vercel Cron | `/api/cron/weekly` | `0 6 * * 0` |
| GitHub Actions | `/api/cron/schedule` | `*/30 * * * *` |
| GitHub Actions | `/api/cron/analytics` | `0 * * * *` |
| GitHub Actions | `/api/cron/viral` | `0 */2 * * *` |

GitHub scheduled workflows run on the repository's default branch, use UTC, and can be delayed.

## Secure the cron routes

All four routes require `Authorization: Bearer <CRON_SECRET>`. Vercel adds this header for its cron requests when `CRON_SECRET` is configured. GitHub Actions reads the same secret from the repository.

Generate a secret locally:

```powershell
node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))'
```

Add the generated value in both places:

1. **Vercel → Project → Settings → Environment Variables**: add `CRON_SECRET` for **Production**.
2. **GitHub → Repository → Settings → Secrets and variables → Actions**: create a repository secret named `CRON_SECRET`.

Do not put the secret in endpoint URLs or source files.

## Deploy and confirm

1. Commit the three `.github/workflows/cron-*.yml` files to the GitHub repository's default branch.
2. From the project folder, run `vercel --prod` to deploy the route authorization and weekly schedule.
3. Check **Vercel → Project → Functions → Cron Jobs** for `/api/cron/weekly`.
4. Check the repository's **Actions** tab for the schedule, analytics, and viral workflows.

Manual `workflow_dispatch` runs execute the real job immediately.
