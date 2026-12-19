# Deploying Tradopus: Dev and Production

## How it fits together

| | Dev | Production |
| --- | --- | --- |
| Git branch | `dev` | `main` |
| Web address | dev.tradopus.com | tradopus.com (and www) |
| Cloudflare Worker | `tradopus-dev` | `tradopus` |
| Supabase project | `tradopus-dev` (Free) | `tradopus-prod` (Free now, Pro at launch) |
| GitHub environment | `dev` | `production` (needs your approval) |
| `NEXT_PUBLIC_APP_ENV` | `dev` | `production` |

Code moves one way: from a feature branch to `dev` through a pull request, then from `dev` to `main` through another pull request. This is the same pipeline as Pegboard and Dino Run, except that Tradopus runs on **Cloudflare Workers** instead of Pages, because its pages are built per user on the server.

- Every pull request runs the **CI** workflow, which lints, type checks, runs the tests and builds the app.
- Every push to `dev` or `main` runs **Deploy**: CI first, then a build with that environment's settings, `wrangler deploy` to its Worker, and a smoke test of the live site. Production waits for your approval in GitHub.
- **Redeploy** (Actions tab) deploys any branch or tag by hand, and that is also how you roll back.
- When a push changes `supabase/migrations/`, the **Database migrations** workflow updates that environment's Supabase project.

Dev shows a small purple "Dev" label in the corner and tells search engines to stay away. Production shows neither.

## Costs (checked December 2026)

- **Supabase:** The Free plan allows 2 active projects, so Dev and Production fit, and both are free for now.
  - Free projects pause after a week with no activity, and you can restore them in one click.
  - Free projects have **no backups**. Before real or paying users arrive, upgrade Production to Pro (from $25/month). Pro never pauses and keeps daily backups for 7 days. See [Launch](#launch).
  - [Supabase pricing](https://supabase.com/pricing)
- **Cloudflare Workers:** the Free plan gives 100,000 requests a day and Workers up to 3 MiB compressed. Tradopus is about 1.6 MiB. Workers Paid ($5/month) raises those limits when you need it.
- **Workers AI** (help assistant and support agent): 10,000 neurons a day free per Cloudflare account. One help answer costs roughly 20 to 30 neurons, so a few hundred questions a day are free. On the Workers Free plan it stops answering past the daily allowance (the widget then offers the contact form); it never charges. [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- **Web3Forms** (support email, optional): the same free account as the nexwavesolutions.net contact form. Free plan: 250 emails a month. [Web3Forms pricing](https://web3forms.com/pricing)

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

### 3. Cloudflare: deploy keys and domains

1. **Account ID:** in the Cloudflare dashboard, open **Workers & Pages**. The Account ID is in the right-hand column.
2. **API token:** go to **My Profile > API Tokens > Create Token** and use the **Edit Cloudflare Workers** template. Set Account Resources to your account and Zone Resources to `tradopus.com`, then create the token and copy it. It is shown only once.
3. **GitHub, repository secrets** (Settings > Secrets and variables > Actions): `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. These are the same two keys Pegboard uses.
4. **GitHub, environment variables.** Add these to the `dev` and `production` environments, next to the Supabase ones:

   | Variable | dev | production |
   | --- | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | dev project URL | prod project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | dev publishable key | prod publishable key |
   | `SITE_URL` | `https://dev.tradopus.com` | `https://tradopus.com` |

   These two keys are public by design, which is why they go under Variables and not Secrets. They are baked into the build, so after you change one, run **Redeploy**.
5. **First deploy:** push to `dev` (or run Actions > Redeploy > dev), then do the same for `main`. The first deploy creates the Workers `tradopus-dev` and `tradopus`.
6. **Domains:** `tradopus.com` is already on Cloudflare, so do this once per Worker. Go to **Workers & Pages >** the Worker **> Settings > Domains & Routes > Add > Custom domain**:
   - `tradopus-dev`: `dev.tradopus.com`
   - `tradopus`: `tradopus.com` and `www.tradopus.com`

   Cloudflare creates the DNS records and certificates itself. Remove any old records for these names that point to Vercel first.

### 4. First database load

Go to **Actions > Database migrations > Run workflow** and run it once on `dev`, then once on `main`. On `main`, approve the run when GitHub asks. This creates the tables in each project. After that, the workflow runs by itself whenever a migration changes.

## Support (help bubble and support inbox)

Every page has a help bubble at the bottom right. Its AI assistant answers questions about Tradopus from the help text in `src/lib/support/knowledge.ts` (keep that file in step when a feature changes). When it can't help, the user sends the contact form. Each question is saved in the `support_requests` table, sorted and given a draft reply by the support agent, emailed to you, and shown in **Support inbox** (`/support-inbox`) to support staff only.

1. **Make yourself support staff** (once per Supabase project, in the SQL editor):
   `insert into public.support_staff (user_id) select id from auth.users where email = 'you@example.com';`
   A **Support inbox** link then shows in the app header.
2. **Email new questions to you (optional, free).** Tradopus uses Web3Forms, like the nexwavesolutions.net contact form, and can reuse the same access key: copy `PUBLIC_WEB3FORMS_KEY` from the nexwave-website Cloudflare Pages project (Settings > Variables), or make a new key at [web3forms.com](https://web3forms.com) for another inbox. Add it as the variable `WEB3FORMS_KEY` on each GitHub environment (`dev`, `production`) and redeploy. Emails arrive with the user's address as Reply-To. Without the key, questions still land in the inbox.
3. **Replying.** In the inbox, **Reply in my email app** opens your email app with the AI draft addressed to the user. After sending, click **Mark answered**. (Web3Forms can't send to users, so replies come from your own mailbox.)

Locally, `next dev` doesn't reach Workers AI (it needs a Cloudflare login), so the assistant answers with the best matching help section. Run with `REMOTE_BINDINGS=1` after `npx wrangler login` to use the real model.

## Buy me a coffee (optional)

Tradopus is free during early access. Settings shows a **Plan: Free** panel saying so. To also show a **Buy me a coffee** button (in the app header and on Settings), make a free page at [buymeacoffee.com](https://buymeacoffee.com) (or Ko-fi, or a Stripe Payment Link), then add its https address as the variable `COFFEE_URL` on each GitHub environment (`dev`, `production`) and redeploy. Without the variable the button stays hidden. Remove the variable when paid plans start.

## Day to day

1. Branch from `dev`, open a pull request into `dev`, and merge it when CI is green. dev.tradopus.com updates in a few minutes.
2. When Dev looks right, open a pull request from `dev` into `main`. tradopus.com updates once you approve the deploy.

When you add a table in a new migration, grant `authenticated` access to it and turn on row level security in the same file, as `20261206000000_table_grants.sql` does. New Supabase projects don't grant API access to tables automatically.

To roll back the app, run **Actions > Redeploy** with an older commit or tag and pick `production`. You can also use the Worker's **Deployments** tab in Cloudflare and choose **Rollback**. Database migrations don't roll back, so undo a database change by writing a new migration.

Run it like Cloudflare does on your own machine: `npm run preview` builds with OpenNext and serves it on the Workers runtime.

## Launch

Until launch, **tradopus.com shows only a "Coming soon" page**. Every address on Production, including sign-in, sign-up and the workers.dev address, shows that page, and search engines are told to stay away. Dev works normally. To open Production:

0. In GitHub, go to Settings > Environments > `production` and add the variable `LAUNCHED` with the value `true`. Then run **Actions > Redeploy** on `main` and pick `production`. To take the site offline again, delete the variable and redeploy.


Do these before real users sign up:

1. **Supabase:**
   - Upgrade the organization that holds `tradopus-prod` to **Pro**, so Production gets backups and never pauses.
   - Under Authentication > Emails > SMTP, connect a sender such as Resend or Postmark using `no-reply@tradopus.com`.
   - Edit the email templates so they say Tradopus.
2. **Cloudflare:** move to Workers Paid ($5/month) when traffic grows beyond the free limits.

Dev can stay on a free project. On Supabase Pro, a second project costs about $10/month more, so only move Dev if you want it to stop pausing.
