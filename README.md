# Tradopus

**See your edge. Master your trades.**

A trading journal for futures and stock traders. Import trades from your platform's CSV export, then see net P&L, win rate, profit factor, expectancy, drawdown, a daily P&L calendar, and what each setup earns and each mistake costs. Every trade can carry a setup, an A to D grade, mistakes, tags, notes, its initial stop and the playbook rules it followed.

- **Playbooks:** each setup with its rules. Shows win rate, average R and what following every rule earned against skipping one.
- **Risk:** R-multiples from each trade's stop, losses that went past 1R, and your own daily loss limit, max risk per trade and max size checked day by day.

Built with Next.js 16 (App Router), Supabase (Postgres, auth, row level security) and Tailwind CSS 4.

## Run it

```bash
npm install
npm run dev
```

Without Supabase settings the app runs in **demo mode** with sample MES and MNQ trades, and nothing is saved. That is enough to click through every screen.

## Connect Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Run the files in `supabase/migrations/` in order in the SQL editor (or `supabase db push` with the Supabase CLI).
3. Copy `.env.example` to `.env.local` and fill in the project URL and publishable (anon) key from Project Settings > API.
4. In Authentication > URL Configuration, set the Site URL to your app's address and add `<your address>/auth/confirm` to the redirect URLs (add `http://localhost:3000/auth/confirm` too for local work).
5. Google sign-in: create an OAuth client (Web application) in Google Cloud Console, add `https://<project-ref>.supabase.co/auth/v1/callback` as its redirect URI, then paste the client ID and secret into Authentication > Sign In / Providers > Google.
6. Email: keep "Confirm email" on. Supabase's built-in mailer is rate limited, so connect your own SMTP (Resend, Postmark, SES) under Authentication > Emails before real users sign up, and edit the templates there to carry the Tradopus name.

### Sign-in flows

| Flow | Starts at | Email link lands on |
| --- | --- | --- |
| Email and password | `/login` | |
| Create account | `/login?mode=signup` | `/auth/confirm` then `/welcome` |
| Magic link | `/login?mode=magic` | `/auth/confirm` then the page they wanted |
| Google | button on `/login` | `/auth/confirm` then the page they wanted |
| Forgot password | `/login?mode=forgot` | `/auth/confirm` then `/reset-password` |
| Change email | `/settings` | `/auth/confirm` then `/settings` |

New users go through `/welcome` (name, experience, markets, platforms, time zone, first account) once before reaching the app. A database trigger makes an empty profile for every new user, however they signed up.

Hosting is Cloudflare Workers through the OpenNext adapter. `npm run preview` runs the Workers build locally.

## Deploying

Dev and Production each get their own branch, address and Supabase project. The step-by-step setup is in [docs/DEPLOY.md](docs/DEPLOY.md).

## Importers

`src/lib/trading/importers.ts` recognises each export from its header row:

| Platform | Export | Read as |
| --- | --- | --- |
| Tradovate | Performance | round trips |
| Tradovate | Fills or Orders | fills |
| TopstepX | Trades | round trips |
| NinjaTrader 8 | Account Performance, Trades | round trips |
| NinjaTrader 8 | Executions | fills |
| Rithmic R\|Trader Pro | Orders | fills |
| Interactive Brokers | Flex Query / Activity Statement trades | fills |
| thinkorswim | Account Statement, Account Trade History | fills |
| Webull | Order history | fills |
| TradeStation | Filled orders | fills |
| Anything else | a trade list with entry and exit prices, or a fill list with side, quantity, price and time | either |

Fill-based files are rebuilt into round trips by following the position from flat to flat, so scale-ins and partial exits stay in one trade and a reversal starts a new one. Re-importing the same file skips trades already saved.

The column names come from public documentation and are **not yet verified against real export files** for every platform. A sample export with account numbers removed is the fastest way to confirm one. Times are stored as the platform wrote them; the import screen can shift them by whole hours.

Point values for common futures (ES, MES, NQ, MNQ, YM, RTY, CL, GC and more) live in `src/lib/trading/instruments.ts`. Anything else is treated as shares.

## Scripts

- `npm test` runs the importer and stats tests (Vitest).
- `npm run typecheck` generates route types and runs TypeScript.
- `npm run lint`, `npm run build`.

## Layout

- `src/lib/trading/` parsing, importers, stats and sample data (pure functions, tested)
- `src/lib/data.ts` server-side data access (Supabase, or sample data in demo mode)
- `src/app/actions.ts` server actions: sign in and out, import, journal edits, delete
- `src/app/(app)/` the signed-in app: dashboard, trades, trade journal, reports, playbooks, risk, import
- `src/proxy.ts` refreshes the session and guards app pages
- `supabase/migrations/` database schema with row level security
