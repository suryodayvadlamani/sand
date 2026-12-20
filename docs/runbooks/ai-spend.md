# AI spend near its limit

Alert: 80% of the daily limit is spent. At 100%, new evaluations stop and people are told to try later. Everything else keeps working.

1. Find who is spending:
   `select user_id, count(*), sum(cost_micro_usd) / 1e6 as usd from llm_calls where created_at > now() - interval '1 day' group by 1 order by 3 desc limit 10;`
2. One heavy account: each person is capped by `AI_USER_DAILY_LIMIT_USD`. Many new accounts from one source: treat it as abuse.
3. Normal growth: raise `AI_GLOBAL_DAILY_LIMIT_USD`, restart the API, and update the threshold in `infra/grafana/alerts.yaml`.
