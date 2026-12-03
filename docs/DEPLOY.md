# Deploying Tradopus: Dev, Test and Production

## How it fits together

| | Dev | Test | Production |
| --- | --- | --- | --- |
| Git branch | `dev` | `test` | `main` |
| Web address | dev.tradopus.com | test.tradopus.com | tradopus.com (and www) |
| Vercel | Preview deployment of `dev` | Preview deployment of `test` | Production deployment |
| Supabase project | `tradopus-dev` (Free org) | `tradopus-test` (Free org) | `tradopus-prod` (Pro org) |
| GitHub environment | `dev` | `test` | `production` (needs approval) |
| `NEXT_PUBLIC_APP_ENV` | `dev` | `test` | `production` |

Code moves one way: feature branch → pull request into `dev` → `test` → `main`.
Every pull request and push runs the **CI** workflow (lint, type check, tests, build).
When a push to `dev`, `test` or `main` changes `supabase/migrations/`, the **Database migrations** workflow applies them to that environment's Supabase project. Production waits for an approval in GitHub first.

Dev and Test show a small purple or orange label in the corner and tell search engines to stay away. Production shows neither.

## Costs (checked December 2026)

- **Supabase**: The Free plan allows 2 active projects per organization, so Dev and Test fit in one free organization. Free projects pause after a week with no activity. You can restore one in a click, and Dev and Test can live with that. Production goes in its own organization on Pro, from $25/month. Pro projects never pause and get daily backups kept for 7 days. [Pricing](https://supabase.com/pricing)
- **Vercel**: Hobby is free, but it is for personal, non-commercial use. Once Tradopus takes paying users, move to Pro ($20/month per member). Everything below works on Hobby. Pro adds "custom environments", but this setup doesn't need them. [Environments](https://vercel.com/docs/deployments/environments)

## One-time setup (only the account owner can do these)

### 1. Supabase: three projects

1. Sign in at supabase.com.
2. In your personal (Free) organization, create a project named `tradopus-dev`, then another named `tradopus-test`. Pick the region closest to you, for example East US. Save each database password in a password manager.
3. Create a new organization named `Tradopus` on the **Pro** plan, and create `tradopus-prod` in it. Use the same region.
4. For **each** project, note the following from Project Settings:
   - The **Project ref**: the id in the project URL, `https://<ref>.supabase.co`.
   - The **Project URL** and the **publishable key**, found under API Keys.
5. In **each** project, open Authentication > URL Configuration and set:
   - Dev: Site URL `https://dev.tradopus.com`. Redirect URLs: `https://dev.tradopus.com/auth/confirm` and `http://localhost:3000/auth/confirm`.
   - Test: Site URL `https://test.tradopus.com`. Redirect URL: `https://test.tradopus.com/auth/confirm`.
   - Production: Site URL `https://tradopus.com`. Redirect URLs: `https://tradopus.com/auth/confirm` and `https://www.tradopus.com/auth/confirm`.
6. **Google sign-in.** Do this in each project, or only in Production at first.
   1. In Google Cloud Console, create an OAuth client of type "Web application".
   2. Add `https://<ref>.supabase.co/auth/v1/callback` as an authorized redirect URI. Add one line per project.
   3. Paste the client ID and secret into Authentication > Sign In / Providers > Google.
   4. One Google client can serve all three projects if you list all three callback URLs.
7. **Email (Production).** The built-in mailer only sends a few emails an hour.
   1. Under Authentication > Emails > SMTP, connect a sender such as Resend or Postmark, using `no-reply@tradopus.com`.
   2. Edit the templates there so they say Tradopus.

### 2. GitHub: environments and secrets

In the repository, open Settings > Environments and create `dev`, `test` and `production`. Give each one:

- **Secret** `SUPABASE_ACCESS_TOKEN`: a personal access token from supabase.com > Account > Access Tokens. The same token works for all three.
- **Secret** `SUPABASE_DB_PASSWORD`: that project's database password.
- **Variable** `SUPABASE_PROJECT_REF`: that project's ref.

On `production`, also tick **Required reviewers** and add yourself. Production database changes then wait for your click.

Create the two long-lived branches from `main`. In GitHub, open Branches > New branch and create `dev` and `test`.

Optional but recommended: in Settings > Rules, protect `main` and `test` so changes only arrive through pull requests with CI passing.

### 3. Vercel: one project, three addresses

1. Sign in at vercel.com with GitHub and import `pallanagendra/tradopus`. The framework is detected as Next.js, so keep the defaults. Production Branch is `main` (Settings > Git).
2. **Environment variables** (Settings > Environment Variables). Add each one with the right scope:
   | Name | Production | Preview, branch `test` | Preview, branch `dev` |
   | --- | --- | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | prod URL | test URL | dev URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | prod key | test key | dev key |
   | `NEXT_PUBLIC_APP_ENV` | `production` | `test` | `dev` |
   | `NEXT_PUBLIC_SITE_URL` | `https://tradopus.com` | `https://test.tradopus.com` | `https://dev.tradopus.com` |

   For the Preview values, choose "Preview" and type the branch name. Feature-branch previews then fall back to whatever plain Preview values you set. Point those at Dev too.
3. **Domains** (Settings > Domains):
   - Add `tradopus.com` and `www.tradopus.com` for Production.
   - Add `test.tradopus.com`, Edit, Connect to environment: Preview, Git branch `test`.
   - Add `dev.tradopus.com`, Edit, Connect to environment: Preview, Git branch `dev`.
4. At your domain registrar, add the DNS records Vercel shows: an A record for the apex domain and CNAME records for `www`, `dev` and `test`. Or switch the domain's nameservers to Vercel.
5. Push to `dev`, `test` and `main` once each, or click Redeploy, so each address builds with its variables.

### 4. First database load

When the GitHub environments are set, run **Actions > Database migrations > Run workflow** once for each branch: `dev`, then `test`, then `main`. This applies every migration in `supabase/migrations/` to that project. After that, it runs on its own whenever a migration changes.

## Day to day

1. Branch from `dev`, open a pull request into `dev`, merge when CI is green. dev.tradopus.com updates in about a minute.
2. When Dev looks right, open a pull request from `dev` into `test`. Check test.tradopus.com.
3. When Test looks right, open a pull request from `test` into `main`. tradopus.com updates, and any new migration waits for your approval in GitHub Actions.

Rolling back the app: in Vercel, open Deployments, pick the last good production deployment and click "Instant Rollback". Database migrations don't roll back on their own, so write new migrations to undo a change.
