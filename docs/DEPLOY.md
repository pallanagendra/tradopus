# Deploying Tradopus: Dev and Production

## How it fits together

| | Dev | Production |
| --- | --- | --- |
| Git branch | `dev` | `main` |
| Web address | dev.tradopus.com | tradopus.com (and www) |
| Vercel | Preview deployment of `dev` | Production deployment |
| Supabase project | `tradopus-dev` (Free) | `tradopus-prod` (Free now, Pro at launch) |
| GitHub environment | `dev` | `production` (needs your approval) |
| `NEXT_PUBLIC_APP_ENV` | `dev` | `production` |

Code moves one way: from a feature branch to `dev` through a pull request, then from `dev` to `main` through another pull request.

- Every pull request and push runs the **CI** workflow, which lints, type checks, runs the tests and builds the app.
- When a push to `dev` or `main` changes `supabase/migrations/`, the **Database migrations** workflow applies the changes to that environment's Supabase project. On Production it waits for your approval in GitHub first.

Dev shows a small purple "Dev" label in the corner and tells search engines to stay away. Production shows neither.

## Costs (checked December 2026)

- **Supabase:** The Free plan allows 2 active projects, so Dev and Production fit, and both are free for now.
  - Free projects pause after a week with no activity, and you can restore them in one click.
  - Free projects have **no backups**. Before real or paying users arrive, upgrade Production to Pro (from $25/month). Pro never pauses and keeps daily backups for 7 days. See [Launch](#launch).
  - [Supabase pricing](https://supabase.com/pricing)
- **Vercel:** Hobby is free, but it is for personal, non-commercial use. Move to Pro ($20/month) once Tradopus charges users. Everything below works on Hobby. [Vercel environments](https://vercel.com/docs/deployments/environments)

## One-time setup

### 1. Supabase: two projects

1. In your Supabase organization, create `tradopus-dev` and `tradopus-prod`.
   - Use the same region for both, for example East US.
   - Save each database password in a password manager.
2. Write down these details for **each** project:
   - The **project ref**. It is the id in the project URL, `https://<ref>.supabase.co`.
   - The **Project URL** and the **publishable key**, both under Project Settings > API Keys.
3. In each project, open Authentication > URL Configuration and set:
   - **Dev:** Site URL `https://dev.tradopus.com`. Redirect URLs `https://dev.tradopus.com/auth/confirm` and `http://localhost:3000/auth/confirm`.
   - **Production:** Site URL `https://tradopus.com`. Redirect URLs `https://tradopus.com/auth/confirm` and `https://www.tradopus.com/auth/confirm`.
4. **Google sign-in** (optional for now):
   1. In Google Cloud Console, create an OAuth client of type "Web application".
   2. Add `https://<ref>.supabase.co/auth/v1/callback` as an authorized redirect URI, one for each project.
   3. In each project, paste the client ID and secret into Authentication > Sign In / Providers > Google.

The built-in email sender only sends a few emails an hour. That is enough while you build. Connect a real sender at launch.

### 2. GitHub: environments and secrets

In the repository, open Settings > Environments and create two environments, `dev` and `production`. Give each one these three settings:

- **Secret** `SUPABASE_ACCESS_TOKEN`: a personal access token from supabase.com > Account > Access Tokens. The same token works for both environments.
- **Secret** `SUPABASE_DB_PASSWORD`: that project's database password.
- **Variable** `SUPABASE_PROJECT_REF`: that project's ref.

On `production`, also tick **Required reviewers** and add yourself.

The `dev` branch already exists.

Optional: in Settings > Rules, protect `main` so changes only arrive through pull requests with CI passing.

### 3. Vercel: one project, two addresses

1. Sign in at vercel.com with GitHub and import `pallanagendra/tradopus`. Keep the defaults. The Production Branch is `main`, under Settings > Git.
2. Add these under Settings > Environment Variables:

   | Name | Production | Preview (all preview branches, including `dev`) |
   | --- | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | prod URL | dev URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | prod key | dev key |
   | `NEXT_PUBLIC_APP_ENV` | `production` | `dev` |
   | `NEXT_PUBLIC_SITE_URL` | `https://tradopus.com` | `https://dev.tradopus.com` |

3. Under Settings > Domains:
   - Add `tradopus.com` and `www.tradopus.com` for Production.
   - Add `dev.tradopus.com`, click Edit, choose Connect to environment: Preview, and enter the Git branch `dev`.
4. At your domain registrar, add the DNS records that Vercel shows: an A record for `tradopus.com`, and CNAME records for `www` and `dev`.
5. Redeploy `dev` and `main` once, so each site builds with its variables.

### 4. First database load

Go to **Actions > Database migrations > Run workflow** and run it once on `dev`, then once on `main`. On `main`, approve the run when GitHub asks. This creates the tables in each project. After that, the workflow runs by itself whenever a migration changes.

## Day to day

1. Branch from `dev`, open a pull request into `dev`, and merge it when CI is green. dev.tradopus.com updates in about a minute.
2. When Dev looks right, open a pull request from `dev` into `main`. tradopus.com updates, and any new migration waits for your approval.

To roll back the app, go to Vercel > Deployments, pick the last good production deployment and click "Instant Rollback". Database migrations don't roll back, so undo a database change by writing a new migration.

## Launch

Do these before real users sign up:

1. **Supabase:**
   - Upgrade the organization that holds `tradopus-prod` to **Pro**, so Production gets backups and never pauses.
   - Under Authentication > Emails > SMTP, connect a sender such as Resend or Postmark using `no-reply@tradopus.com`.
   - Edit the email templates so they say Tradopus.
2. **Vercel:** move to Pro if Tradopus charges users.

Dev can stay on a free project. On Supabase Pro, a second project costs about $10/month more, so only move Dev if you want it to stop pausing.
