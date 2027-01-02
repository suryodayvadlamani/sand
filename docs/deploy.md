# Deploying Sanvad

Sanvad runs in four places. The web app, API, worker and mobile app deploy from this repository when `main` changes.

| Part           | Where                          | Config in this repo    |
| -------------- | ------------------------------ | ---------------------- |
| Web (Next.js)  | Vercel                         | `apps/web/vercel.json` |
| API and worker | Render, Singapore              | `render.yaml`          |
| Postgres       | Neon via Vercel, AWS Singapore | `DATABASE_URL` secret  |
| Redis          | Render, private network        | `render.yaml`          |
| Mobile (Expo)  | EAS Build and Submit           | `apps/mobile/eas.json` |

The API and worker run all the time and keep jobs in Redis, which Vercel's functions aren't built for. Render runs both from the same Dockerfile, runs migrations before each deploy, and keeps Redis off the public internet. Postgres is a Neon database made from your Vercel account, in the same region as Render so queries stay fast. Singapore is the closest region to India for both.

## What you need first

1. **A domain**, such as `sanvad.in`. This one isn't optional. Sign-in cookies are set by the API and must reach it from the website, which only works when both sit under one parent domain: the site on `sanvad.in` (or `www.`), the API on `api.sanvad.in`. A `vercel.app` site can't sign in to an `onrender.com` API.
2. **An email service with SMTP**, such as Resend, Postmark or Amazon SES, set up to send from your domain. Sign-in is by emailed code, and the API won't start in production without it.
3. **An Anthropic API key** from the Claude Console. Production always uses real feedback: the API refuses to start with simulated feedback.
4. **Accounts:** Vercel (with the Neon integration), Render and Expo, each signed in with GitHub so they can read this repository. Apple Developer and Google Play Console accounts only when you publish the mobile app.

Vercel's free Hobby plan is for non-commercial use, so a paid launch needs Vercel Pro. Neon's free plan covers 1 GB of storage per project; Neon shows paid plans in Vercel if you outgrow it. Render's API, worker and Redis are paid plans; Render shows the monthly total before you create them.

## Order

### 1. Neon: Postgres

1. In Vercel, open **Storage > Create Database**, pick **Neon**, then the **Free** plan.
2. Pick the region **AWS Asia Pacific (Singapore)**, name it `sanvad`, and create it. It doesn't need to be connected to the web project, which never talks to the database.
3. Open the database's **Connect** page (or **Open in Neon**) and copy the **direct** connection string: the host without `-pooler`, ending in `?sslmode=require`. The API sets a statement timeout when it connects, which Neon's pooled address may refuse, and migrations are safest on a direct connection.

Keep the string somewhere safe for the next step. It's a password: it never goes in this repository.

### 2. Render: API, worker, Redis

1. In Render, choose **New > Blueprint** and pick this repository. It reads `render.yaml`.
2. Render asks for the values marked `sync: false`. Fill them in:

   | Variable                                   | Value                                                          |
   | ------------------------------------------ | -------------------------------------------------------------- |
   | `DATABASE_URL`                             | Neon's direct string, on both `sanvad-api` and `sanvad-worker` |
   | `ANTHROPIC_API_KEY`                        | Your key, on both `sanvad-api` and `sanvad-worker`             |
   | `API_PUBLIC_URL`                           | `https://api.sanvad.in`                                        |
   | `WEB_ORIGINS`                              | `https://sanvad.in` (comma-separate more, such as `www.`)      |
   | `COOKIE_DOMAIN`                            | `.sanvad.in`                                                   |
   | `SMTP_URL`                                 | From your email service, such as `smtps://user:pass@host:465`  |
   | `MAIL_FROM`                                | `Sanvad <no-reply@sanvad.in>`                                  |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Leave empty unless you set up Google sign-in                   |
   | `SENTRY_DSN`                               | Optional                                                       |

   Render makes `AUTH_SECRET` itself and wires `REDIS_URL` to the new Redis.

3. Create it. Before the first API start, Render runs the migrations and loads the question bank.
4. On `sanvad-api`, open **Settings > Custom Domains**, add `api.sanvad.in`, and add the DNS record Render shows at your domain registrar.
5. Check `https://api.sanvad.in/health/ready` returns `"status":"ok"`.

Deploys then wait for GitHub's checks to pass on `main`. A value added later goes in each service's **Environment** page, because Render only asks for `sync: false` values once.

### 3. Vercel: the website

1. In Vercel, choose **Add New > Project** and import this repository.
2. Set **Root Directory** to `apps/web`. Vercel reads `apps/web/vercel.json` for the install and build commands, which run from the repository root so the shared packages build first.
3. Add these under **Environment Variables** for Production:

   | Variable                       | Value                                        |
   | ------------------------------ | -------------------------------------------- |
   | `NEXT_PUBLIC_API_URL`          | `https://api.sanvad.in`                      |
   | `NEXT_PUBLIC_SITE_URL`         | `https://sanvad.in`                          |
   | `NEXT_PUBLIC_GOOGLE_SIGN_IN`   | `false`, or `true` with Google set up        |
   | `NEXT_PUBLIC_SUPPORT_EMAIL`    | Optional, such as `help@sanvad.in`           |
   | `NEXT_PUBLIC_SENTRY_DSN`       | Optional                                     |
   | `ENABLE_EXPERIMENTAL_COREPACK` | `1`, so Vercel uses this repo's pnpm version |

   These are built into the pages, so change them by redeploying.

4. Deploy, then add `sanvad.in` under **Settings > Domains** and add the DNS records Vercel shows.
5. Sign in on `https://sanvad.in` with your email. The code arrives from `MAIL_FROM`.

Pushes to other branches get preview sites. They can show the marketing pages, but sign-in on them won't work, because their addresses aren't under your domain.

### 4. Make yourself admin

In Neon, open the `sanvad` database's **SQL Editor** (from Vercel: **Storage > sanvad > Open in Neon**), and run:

```sql
update users set role = 'admin' where email = 'you@example.com';
```

### 5. EAS: the mobile app

From `apps/mobile`, on your own computer:

```sh
pnpm dlx eas-cli login
pnpm dlx eas-cli init
```

`eas init` prints a project id. Add it to `apps/mobile/app.config.ts` as `extra: { eas: { projectId: '…' } }`, and replace the placeholder bundle id `app.sanvad.mobile` with yours. Neither can change after the first store release.

Then set the API address for builds, in the Expo dashboard under **Environment variables**, or:

```sh
pnpm dlx eas-cli env:create --name EXPO_PUBLIC_API_URL --value https://api.sanvad.in --environment production --environment preview --visibility plaintext
```

| Command                                                       | What it makes                             |
| ------------------------------------------------------------- | ----------------------------------------- |
| `pnpm dlx eas-cli build --profile preview --platform android` | An installable test build, shared by link |
| `pnpm dlx eas-cli build --profile production --platform all`  | Store builds                              |
| `pnpm dlx eas-cli submit --platform ios` (or `android`)       | Sends the latest store build for review   |

The mobile app signs in with the `sanvad://` link scheme, which the API already trusts, so it needs no cookie domain.

## Environment variables in one place

| Service        | File that lists them       | Where production values live                                                       |
| -------------- | -------------------------- | ---------------------------------------------------------------------------------- |
| API and worker | `.env.example` (root)      | Render, per service and `sanvad-shared` group; the database string comes from Neon |
| Web            | `apps/web/.env.example`    | Vercel project settings                                                            |
| Mobile         | `apps/mobile/.env.example` | EAS environment variables                                                          |

No secret goes in this repository. The AI spend limits (`AI_USER_DAILY_LIMIT_USD`, `AI_GLOBAL_DAILY_LIMIT_USD`) are in the `sanvad-shared` group in Render; raise them there, not in code.
