# Feedback is slow, refused or failing

Alerts: p95 above 15 seconds, or more than 5% of model calls not succeeding.

1. See what is going wrong:
   `select status, model, refusal_category, count(*), avg(latency_ms)::int from llm_calls where created_at > now() - interval '1 hour' group by 1, 2, 3 order by 4 desc;`
2. `failed`: check Anthropic's status page and the API logs for rate limits or an expired key.
3. `refused`: look at the category. A spike usually follows a prompt or question change, so undo it and run the evaluation set.
4. `invalid_output`: check whether output tokens are near the task's cap in `packages/ai/src/ai-tasks.ts`. To raise it without a deploy, set `AI_PRACTICE_FEEDBACK_MAX_OUTPUT_TOKENS` and restart.
5. To switch model without a deploy, set `AI_PRACTICE_FEEDBACK_MODEL` and restart. Scores can shift between models, so do this only in an incident.

Failed evaluations release their credit automatically. A mock interview that can’t be scored releases all its credits, and the person can press Try again.
