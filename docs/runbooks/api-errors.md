# API errors

Alert: more than 2% of requests failed for 5 minutes.

1. Open `/health/ready`. It names the dependency that is down, Postgres or Redis.
2. In Grafana, check which route is failing and whether it began with a deploy. If it did, roll back first and investigate after.
3. Find one failing request in the logs (`level >= 50`) and follow its `traceId`.
4. If Postgres is out of connections, look for long transactions: `select pid, state, now() - xact_start, query from pg_stat_activity order by 3 desc limit 10;`

People can retry safely: answers are kept on their device and a repeated submission is never charged twice.
