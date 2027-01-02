# AI configuration flow

How every AI feature gets its prompt and model settings, calls the model, and is accounted for. This describes the **target** design. Each part is marked:

- ✅ **Exists**: in the code today.
- 🟡 **Planned** or **Next**: not built yet. **Next** marks a task to add to the registry with its feature code.

What exists today is one call type, `practice_feedback`. Its prompt, prompt version, model settings and output schema all live in one file, the task registry `packages/ai/src/ai-tasks.ts` (section 2).

## Flow

```mermaid
flowchart TD
    subgraph feature["Feature module (API or worker)"]
        F["e.g. SubmitAnswer<br/>✅ practice feedback<br/>🟡 resume, JD match, interview, …"]
    end

    subgraph ai["packages/ai"]
        REG["✅ Task registry: ai-tasks.ts<br/>prompt text + version, model, effort,<br/>max output tokens, output schema"]
        BUILD["build request<br/>✅ practiceFeedbackRequest() via taskRequest()"]
    end

    subgraph server["packages/server/src/ai: AiService (the only way to the model)"]
        RESOLVE["resolve settings<br/>✅ env var → registry<br/>🟡 DB override first"]
        ADMIT["✅ admit()<br/>rate limit + worst-case budget hold"]
        RUN["✅ run()<br/>stream, parse, refusal handling"]
        FINISH["✅ finish()<br/>settle budget, write call log"]
    end

    CACHE["🟡 override cache<br/>(about 60 s per process)"]
    OVR[("🟡 ai_task_overrides")]
    ENV["✅ AI_&lt;TASK&gt;_MODEL / _EFFORT /<br/>_MAX_OUTPUT_TOKENS"]
    LLM["✅ Provider from AI_PROVIDER<br/>Anthropic, an OpenAI-style API, or simulated"]
    LOG[("✅ llm_calls<br/>tokens, cost, model, prompt_version")]
    METRICS["✅ metrics + trace spans"]
    ADMINUSE["✅ /admin/usage<br/>🟡 group by prompt version"]
    ADMINCFG["🟡 admin task config page"]

    F -->|"task + input"| BUILD
    REG --> BUILD
    BUILD -->|"StructuredRequest"| ADMIT
    ADMIT --> RESOLVE
    RESOLVE --> CACHE --> OVR
    RESOLVE --> ENV
    RESOLVE --> REG
    ADMIT -->|"ticket (settings fixed here)"| RUN
    RUN --> LLM
    LLM -->|"text + usage"| RUN
    RUN --> FINISH
    FINISH --> LOG
    FINISH --> METRICS
    LOG --> ADMINUSE
    ADMINCFG -->|"append override"| OVR
```

## 1. AI modules (call types)

Each module is one entry in `AI_TASKS` in `packages/ai/src/ai-tasks.ts`. `CallType` and `CALL_TYPES` are derived from its keys, so adding an entry is what adds a call type, and adding a call type is the only way to add a model call (ADR 6).

| Call type                    | What it does                                                 | Status    |
| ---------------------------- | ------------------------------------------------------------ | --------- |
| `practice_feedback`          | Scores one practice answer on five dimensions, with feedback | ✅ Exists |
| `resume_profile`             | Reads profile details from a resume for the person to check  | ✅ Exists |
| `resume_tailoring`           | Writes a version of a resume for one job                     | ✅ Exists |
| `role_plan`                  | Compares a profile with a job and writes a weekly prep plan  | ✅ Exists |
| `interview_plan`             | Writes the questions for one mock interview                  | ✅ Exists |
| `coaching_plan`              | Writes questions and hints for coached practice or a retest  | ✅ Exists |
| `interview_move`             | Chooses a follow-up, or moves on, after each answer          | ✅ Exists |
| `interview_scoring`          | Scores one interview or coached practice question            | ✅ Exists |
| `interview_debrief`          | Sums up a scored interview in a few lines                    | ✅ Exists |
| `resume_evaluation`          | Assesses a resume against the person's target role           | 🟡 Next   |
| `resume_jd_matching`         | Compares a resume with a job description                     | 🟡 Next   |
| `behavioral_answer_feedback` | Feedback on a behavioural (STAR-style) answer                | 🟡 Next   |
| `technical_answer_feedback`  | Feedback on a technical answer, including correctness        | 🟡 Next   |

The tasks marked next have no registry entry yet, on purpose: an entry is added together with the feature code that calls it, so `CALL_TYPES` only ever lists tasks that run.

No other model calls exist. The evaluation runner (`apps/worker/src/eval/main.ts`) calls the model too, but it reuses `practice_feedback` to compare models and is not a separate task.

`behavioral_answer_feedback` overlaps with today's `practice_feedback`, which already uses a situation, action and result rubric. Decide whether it is a new call type or a new prompt version of `practice_feedback` before building it. A new call type gets its own budget line, its own settings and its own rows on the usage page.

## 2. One central config file: the task registry ✅

`packages/ai/src/ai-tasks.ts` is the one place to change a task. Each entry in `AI_TASKS` holds:

| Field                                                  | What it is                                                                     |
| ------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `prompt.version`                                       | Recorded on every call as `prompt_version`                                     |
| `prompt.instructions`                                  | The fixed system prompt, identical on every call so the prompt cache reuses it |
| `model.model`, `model.effort`, `model.maxOutputTokens` | Defaults, overridden by `AI_<TASK>_MODEL`, `_EFFORT` and `_MAX_OUTPUT_TOKENS`  |
| `outputSchema`                                         | The Zod schema the answer must match                                           |

```ts
export const AI_TASKS = {
  practice_feedback: {
    prompt: { version: 'practice-feedback/1', instructions: PRACTICE_FEEDBACK_INSTRUCTIONS },
    model: { model: 'claude-opus-5-5', effort: 'low', maxOutputTokens: 6_000 },
    outputSchema: practiceFeedbackSchema,
  },
} satisfies Record<string, AiTaskDefinition>;

export type CallType = keyof typeof AI_TASKS;
```

Who reads it:

- **The prompt builder.** `practiceFeedbackRequest()` (`packages/ai/src/practice/feedback-prompt.ts`) puts together only the cached context and the per-call input, and passes them to `taskRequest('practice_feedback', …)`, which fills in the call type, prompt version, instructions and output schema from the entry.
- **`config.ts`** (`packages/server/src/config/config.ts`) generates the `AI_<TASK>_*` variables from `CALL_TYPES` and lays any that are set over the entry's `model`. The result is `config.ai.models`.
- **`AiService`** takes its model settings from `config.ai.models` in `admit()`, and refuses any request whose prompt version or instructions differ from the task's entry, so every prompt sent is one in the registry.
- **The evaluation runner** (`apps/worker/src/eval/main.ts`) uses the same settings and swaps only the model when it compares models.

### Adding a task

1. Add one entry to `AI_TASKS`: prompt version and text, model settings and output schema. The call type, its environment overrides, its rate-limit and budget line, and its rows on the usage pages follow from that entry.
2. Write the task's builder: a function that turns the feature's data into `stableContext` and `input` and calls `taskRequest()` with the new call type.
3. Add the prompt's hash to `PROMPT_HASHES` in `packages/ai/src/ai.test.ts`, and list the new variables in `.env.example`.

### Rules

- **Prompt text and version change together.** `packages/ai/src/ai.test.ts` keeps a hash of every shipped version's text. Changing a prompt's words without giving it a new version fails the test, so the call log's `prompt_version` always names one text.
- **Only the fixed parts live here.** The input that changes on every call (the question, the answer, the profile) is put together by each task's builder.
- **Prompt text is code.** It is reviewed in a pull request and checked with the evaluation set (`pnpm eval`). It is never edited at runtime (see section 5).
- It stays in `packages/ai`, so it has no framework dependencies, and the API, worker and evaluation runner all read the same entry.

## 3. How a module calls the model

| Step | What happens                                                                                                                                                                                                  | Status                     |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| 1    | The feature calls the task's builder, for example `practiceFeedbackRequest({ question, answer, profile })`.                                                                                                   | ✅                         |
| 2    | The builder returns a provider-neutral `StructuredRequest`: `callType`, `promptVersion`, `instructions`, `stableContext` (cached), `input` (changes every call), `outputSchema`.                              | ✅                         |
| 3    | `AiService.admit(request, owner)` resolves the settings for `callType`, applies the per-minute rate limit, and holds the worst-case cost against the daily budgets. The resolved settings go into the ticket. | ✅ (🟡 database overrides) |
| 4    | `AiService.run(request, ticket)` streams the call through `LlmClient`. The prompt is sent as the system text plus two user blocks with cache breakpoints, and the output is checked against the schema.       | ✅                         |
| 5    | `finish()` corrects the budget hold to the real cost and writes the call log and metrics. A failure here is logged, but the person still gets their result.                                                   | ✅                         |

Features never import a vendor SDK and never pick a model. They name a task, and `AiService` does the rest.

Settings are resolved once, in `admit()`, and stored in the ticket. A call that is in flight keeps its settings even if an override changes before it finishes, and the budget hold matches the model that actually runs.

### Where settings come from

Settings are resolved in this order, and the first one set wins:

1. 🟡 **Database override** for the call type (section 5), read through a cache of about a minute.
2. ✅ **Environment variables** `AI_<CALL_TYPE>_MODEL`, `AI_<CALL_TYPE>_EFFORT` and `AI_<CALL_TYPE>_MAX_OUTPUT_TOKENS`, for example `AI_PRACTICE_FEEDBACK_MODEL`. These are generated for every call type in `packages/server/src/config/config.ts`, and invalid values stop the process at startup. A change needs a restart.
3. ✅ **`AI_MODEL`**, which sets the model alone, for every task.
4. ✅ **The task's registry entry** in `packages/ai/src/ai-tasks.ts`. Its output caps are set for Claude, so other providers get at least 8,000 tokens.

Each field resolves on its own. An override that sets only the model keeps the default effort and output cap.

## 4. Token and cost tracking ✅

Every model call writes one row to `llm_calls` (`packages/db/src/schema/operations.ts`). Failed, refused and invalid calls are logged too. The row never holds prompt or answer text.

| Column                                                                     | Meaning                                                                       |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `call_type`                                                                | The task                                                                      |
| `prompt_version`                                                           | Which prompt produced it                                                      |
| `model`                                                                    | The model that answered. After a refusal fallback, this is the fallback model |
| `input_tokens`, `cache_read_tokens`, `cache_write_tokens`, `output_tokens` | Token counts from the API. Output includes thinking                           |
| `cost_micro_usd`                                                           | Priced per attempt, so a fallback is charged at each model's own rate         |
| `status`, `refusal_category`, `latency_ms`, `time_to_first_token_ms`       | Outcome and speed                                                             |
| `subject_id`, `user_id`, `org_id`                                          | What the call was for, and who made it                                        |

Total tokens are the sum of the four token columns (`totalTokens()` in `packages/ai/src/models.ts`). The same figures go to OpenTelemetry: the `sanvad.ai.calls`, `sanvad.ai.tokens` (by kind), `sanvad.ai.cost` and duration metrics, labelled by call type and model. Each call's trace span carries the call type, prompt version, every token count and the total.

The admin page `/admin/usage` groups calls by call type and model and shows tokens (including the total), cost and failures. Below that, **Tokens per person** totals tokens and cost per person per UTC day, week (from Monday) or month, from `GET /v1/admin/ai-usage/by-user?period=day|week|month&periods=N&userId=…`. It reads the existing `user_id` and `created_at` columns, and each view is recorded in `audit_events`.

To compare prompt versions:

- 🟡 Add `prompt_version` to the usage page's grouping, so a new version's cost and failure rate sit beside the old one's.
- Until then, query directly:
  `select call_type, prompt_version, model, count(*), avg(input_tokens + cache_read_tokens + cache_write_tokens + output_tokens)::int as avg_tokens, sum(cost_micro_usd) / 1e6 as usd from llm_calls where created_at > now() - interval '7 days' group by 1, 2, 3 order by 1, 2;`
- Quality is compared offline with the evaluation set (`packages/ai/evals/README.md`), because the call log holds no answers.

## 5. Later: admin overrides in the database 🟡

The goal is to change a task's model, effort or output cap without a deploy or a restart.

**Table** `ai_task_overrides`. It is append-only, like the credit ledger: a change is a new row, and the latest row for a call type wins.

| Column                                 | Notes                                                                               |
| -------------------------------------- | ----------------------------------------------------------------------------------- |
| `id`, `created_at`                     |                                                                                     |
| `call_type`                            | Must be one of `CALL_TYPES`                                                         |
| `model`, `effort`, `max_output_tokens` | Each can be null, meaning "use the next source"                                     |
| `prompt_version`                       | Can be null. Picks one of the versions **already in the registry**, never free text |
| `reason`                               | Required. Why it changed                                                            |
| `created_by`                           | The admin's user id                                                                 |

A row with every field null clears the override, and the task falls back to the env var or the registry. Values are checked with the same enums the env vars use (`MODEL_IDS`, `EFFORT_LEVELS`, `MAX_OUTPUT_TOKENS_LIMIT`). Each change also writes to `audit_events`.

**Reading.** This part is not built: today `admit()` reads `config.ai.models`, the registry with env overrides. A small `AiTaskSettings` provider in `packages/server/src/ai` loads the latest row for every call type in one query and keeps the result in memory for about 60 seconds. With several API and worker processes, a change reaches every process within a minute. If the database read fails, the provider keeps using its last good copy. If it has none, it uses the env vars and the registry. A broken settings table never stops feedback. `admit()` calls the provider in place of reading `config.ai.models` directly.

**Admin tool.** This page sits next to `/admin/usage` and uses the same admin role. It shows, for each call type:

- the settings in force and where each value came from (override, env var or registry)
- the last 7 days of cost and failures at those settings
- a form to set or clear an override, with a required reason
- the change history

Its request and response schemas go in `packages/contracts`, and its data hooks in `packages/api-client`.

**What overrides must not do.** They must not hold prompt text. A prompt edited at runtime skips review and the evaluation set, and it would break the link between `prompt_version` and the words sent. Overrides can only choose between prompt versions that shipped in code. Switching model also shifts scores (`docs/runbooks/ai-feedback.md`), so the page should say so next to the model field.

## 6. Starting model per task (recommendation)

Prices per million tokens (input / output), from `packages/ai/src/models.ts`: Opus 5.5 $4 / $20, Sonnet 5.5 $2 / $10, Haiku 5.5 $0.10 / $0.50. Haiku costs about 1/40 of Opus per token and Sonnet about half.

These are starting points. Each one should be confirmed with the evaluation set on real, hand-scored inputs before it ships, because no real evaluation data exists yet.

| Call type                    | Start with                                     | Why                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `practice_feedback`          | Opus 5.5, low effort (today's default)         | Its scores are the product, and the rubric asks for judgement: it must allow for answers in a second language, and it must not invent facts in the outline. This is the highest-volume call, so it is the biggest saving if a cheaper model holds up. Run `pnpm eval` with Sonnet 5.5 and Haiku 5.5 on a real set, and switch only if the error and band agreement stay within tolerance. |
| `behavioral_answer_feedback` | Same as `practice_feedback`                    | Same task shape and rubric.                                                                                                                                                                                                                                                                                                                                                               |
| `technical_answer_feedback`  | Opus 5.5, medium effort                        | It has to judge whether technical content is correct. Wrong feedback here does the most harm, and more thinking helps with correctness.                                                                                                                                                                                                                                                   |
| `resume_evaluation`          | Sonnet 5.5, low effort                         | A structured review against a role. This is everyday work that doesn't need the top model, and it runs rarely per person.                                                                                                                                                                                                                                                                 |
| `resume_jd_matching`         | Haiku 5.5 to extract, then Sonnet 5.5 to match | Pulling skills and requirements out of both documents is extraction, which Haiku handles at a fraction of the cost, and the extracted resume can be cached and reused across many job descriptions. The match explanation needs judgement, so use Sonnet. If one call is simpler, start with Sonnet alone.                                                                                |

Before moving a task to a cheaper model, try the same model at a lower effort. Then judge cost per completed answer, not per call: a cheaper model that produces more `invalid_output` retries is not cheaper. The usage page's failure count shows this.

## Related

- ADR 6: only `packages/server/src/ai` may call the model (`docs/adr/README.md`)
- Incidents: `docs/runbooks/ai-feedback.md`, `docs/runbooks/ai-spend.md`
- Choosing a model with data: `packages/ai/evals/README.md`
- The task registry: `packages/ai/src/ai-tasks.ts`
