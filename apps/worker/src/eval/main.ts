/**
 * Scores the evaluation set with each model and compares the result with the
 * human scores. Real model calls cost money, so it needs --confirm-spend.
 */
/* eslint-disable no-console -- command-line tool */
import {
  evaluationSetSchema,
  MODEL_IDS,
  practiceFeedbackRequest,
  summarize,
  worstCaseCostMicroUsd,
  type EvaluationCase,
  type ModelReport,
  type ScoredCase,
} from '@sanvad/ai';
import { createLlmClient, loadBaseConfig, type LlmClient } from '@sanvad/server';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

const DEFAULT_SET = new URL(
  '../../../../packages/ai/evals/practice.placeholder.json',
  import.meta.url,
);
const config = loadBaseConfig(process.env);
/**
 * The task's settings from packages/ai/src/ai-tasks.ts, with any AI_PRACTICE_FEEDBACK_*
 * override applied, so each model is compared at the effort and cap that run in production.
 */
const settingsFor = (model: string) => ({ ...config.ai.models.practice_feedback, model });
/** Claude's models are compared with each other. Any other provider is scored on its one model. */
const models: readonly string[] =
  config.ai.provider === 'anthropic' || config.ai.provider === 'simulated'
    ? MODEL_IDS
    : [config.ai.models.practice_feedback.model];
const toRequest = ({ question, answer, profile }: EvaluationCase) =>
  practiceFeedbackRequest({ question, answer, profile });
const print = (line: string) => process.stdout.write(`${line}\n`);
const usd = (microUsd: number) => `$${(microUsd / 1_000_000).toFixed(4)}`;

async function scoreCase(
  client: LlmClient,
  model: string,
  item: EvaluationCase,
): Promise<ScoredCase> {
  const request = toRequest(item);
  const startedAt = performance.now();
  const completion = await client.complete(request, {
    settings: settingsFor(model),
    onText: () => undefined,
  });
  if (completion.outcome !== 'complete') throw new Error(completion.outcome);
  const { scores } = request.outputSchema.parse(JSON.parse(completion.text));
  return {
    id: item.id,
    human: item.humanScores,
    model: scores,
    costMicroUsd: completion.costMicroUsd,
    latencyMs: performance.now() - startedAt,
  };
}

async function evaluateModel(
  client: LlmClient,
  model: string,
  cases: EvaluationCase[],
): Promise<ModelReport> {
  const scored: ScoredCase[] = [];
  let failed = 0;
  // One at a time, so latency is comparable and rate limits are not a factor.
  for (const item of cases) {
    try {
      scored.push(await scoreCase(client, model, item));
    } catch (error) {
      failed += 1;
      print(`  ${model} ${item.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return summarize(model, scored, failed);
}

const { values } = parseArgs({
  args: process.argv.slice(2).filter((argument) => argument !== '--'),
  options: { set: { type: 'string' }, 'confirm-spend': { type: 'boolean', default: false } },
});
// pnpm runs this from apps/worker; paths are given relative to where the command was typed.
const path = values.set ? resolve(process.env.INIT_CWD ?? process.cwd(), values.set) : DEFAULT_SET;
const { source, cases } = evaluationSetSchema.parse(JSON.parse(await readFile(path, 'utf8')));

const ceiling = models
  .flatMap((model) =>
    cases.map((item) => {
      const request = toRequest(item);
      const chars =
        request.instructions.length + request.stableContext.length + request.input.length;
      return worstCaseCostMicroUsd(settingsFor(model), chars);
    }),
  )
  .reduce((sum, cost) => sum + cost, 0);

print(`${cases.length} answers x ${models.length} models, provider ${config.ai.provider}`);
if (config.ai.provider !== 'simulated' && !values['confirm-spend']) {
  print(`This will cost at most ${usd(ceiling)}. Run again with --confirm-spend to go ahead.`);
  process.exit(0);
}
const client = createLlmClient(config);
const reports: ModelReport[] = [];
for (const model of models) reports.push(await evaluateModel(client, model, cases));
console.table(
  reports.map((report) => ({
    model: report.model,
    scored: report.scored,
    failed: report.failed,
    'error (0-100)': report.overallError.toFixed(1),
    bias: report.overallBias.toFixed(1),
    'same band': `${Math.round(report.bandAgreement * 100)}%`,
    'cost/answer': usd(report.costPerAnswerMicroUsd),
    'median ms': report.medianLatencyMs,
  })),
);
if (config.ai.provider === 'simulated')
  print('Simulated provider: these numbers say nothing about any model.');
if (source === 'placeholder') print('Placeholder answers: do not choose a model from this run.');
