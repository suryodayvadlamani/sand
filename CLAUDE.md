# Sanvad

See README.md for setup and docs/adr/README.md for why things are the way they are.

- Run `pnpm check` before calling work done, and `pnpm test:e2e` when touching the API, worker or web flows.
- Put rules in `packages/domain`, schemas in `packages/contracts`, and anything both clients need in `packages/api-client`. Screens stay thin.
- Colours and sizes come only from `packages/theme/src/tokens.ts`.
- Call the model only through `AiService` in `packages/server/src/ai`.
- Nest constructors need explicit `@Inject(...)`, because the build emits no decorator metadata.
- The credit ledger is append-only. Correct it with a new entry.
- Never log answers, profiles, emails or sign-in codes. Development's printed code is the one exception.
- Run lint as plain `eslint .`. Passing `--config` silently switches off the import boundary rules.
- Migrations: `pnpm --filter @sanvad/db generate`, then read the SQL.
