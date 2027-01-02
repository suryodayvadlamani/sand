# Sanvad

Interview practice with AI feedback. Fill your profile from a resume and turn a job description into a weekly prep plan and a resume tailored to the job. Answer a question, get scored on five things, then try again. Practise for one role with hints, feedback and retries, and retest your weak topics. Or take a mock interview written for the job, with follow-up questions and a full report. The dashboard shows your next step, and your scores are followed over time.

## Run it

You need Node 24.3 or newer. Docker is optional.

```sh
corepack enable        # once, so `pnpm` works (use sudo if Node is in a system folder)
pnpm install
pnpm env:create        # writes .env with a fresh sign-in secret
pnpm infra:local       # Postgres and Redis. Leave open and use a second terminal.

pnpm db:setup          # tables and 24 practice questions
pnpm dev               # web http://localhost:3000, API http://localhost:4000
```

The first `infra:local` compiles Redis, which takes a minute or two. With Docker, `pnpm infra:docker` does the same job and adds Grafana on port 3001.

Sign-in codes are printed in the `pnpm dev` output until you set `SMTP_URL`.

**Feedback is simulated until you add a key.** To use Claude, set `AI_PROVIDER=anthropic` and `ANTHROPIC_API_KEY` in `.env`, then restart. Each answer then costs money, up to the daily limits in the same file.

**Use another model for local testing.** Set the provider, model name and key. Gemini has a free tier: create a key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey), then in `.env`:

```sh
AI_PROVIDER=gemini
AI_MODEL=gemini-3.5-flash-lite
AI_API_KEY=your-key
AI_INPUT_PRICE_USD=0
AI_OUTPUT_PRICE_USD=0
```

Google may use what you send on the free tier to improve its products, and people may read it, so test with a made-up resume. The app's consent text still names Anthropic, which is why production refuses every provider but `anthropic`. `openai` works the same way, and `custom` takes any OpenAI-style service through `AI_BASE_URL`. The model must support JSON schema output.

**Mobile:** with the API running, `pnpm dev:mobile`, then open it in a simulator or a development build. On a real phone, set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env.local` to your computer's network address.

**Credits:** new accounts get 10. To add more while testing, open your credit balance at the top of the page and press **Add 10 test credits**. Production has no such button. A mock interview holds 5 credits and gives back what it doesn’t score. Coached practice uses one for each answer. Its report is written by the worker, which `pnpm dev` starts too.

**Admin page** (`/admin/usage`): `update users set role = 'admin' where email = '…';`

## Where things are

| Path                  | What it holds                                                          |
| --------------------- | ---------------------------------------------------------------------- |
| `apps/api`            | NestJS API: sign-in, practice, interviews, credits, privacy            |
| `apps/worker`         | Interview scoring, background jobs and the evaluation runner           |
| `apps/web`            | Next.js: landing, pricing, blog and the app                            |
| `apps/mobile`         | Expo app                                                               |
| `packages/theme`      | Colours, type and spacing for web and mobile                           |
| `packages/domain`     | Business rules with no framework                                       |
| `packages/contracts`  | Request and response schemas, and OpenAPI                              |
| `packages/api-client` | API client, data hooks and the practice flow, shared by web and mobile |
| `packages/db`         | Schema, migrations and seed questions                                  |
| `packages/ai`         | Prompts, model settings, prices and evaluation scoring                 |
| `packages/server`     | Nest modules shared by the API and worker                              |
| `infra`               | Docker Compose, Dockerfile, Grafana dashboard and alerts               |
| `docs`                | [Decisions](docs/adr/README.md) and [runbooks](docs/runbooks)          |

## Deploy

Web on Vercel, API and worker on Render, mobile through EAS: see [docs/deploy.md](docs/deploy.md).

## Check your work

```sh
pnpm check       # lint, types, unit tests and builds
pnpm test:e2e    # API, worker and browser tests against throwaway databases
```

The browser tests need Chromium once: `pnpm --filter @sanvad/web exec playwright install chromium`.

## Change the look

Edit `packages/theme/src/tokens.ts` and run `pnpm --filter @sanvad/theme build`. Web and mobile both update, and the tests fail if any text drops below WCAG AA contrast.
