# Queue stuck or a job failed

Alerts: a job waited more than 5 minutes, or an account deletion failed for good.

1. Check the worker is running and can reach Redis. Its log says `Worker ready` at start.
2. Redis must use `maxmemory-policy noeviction`. Otherwise it can drop jobs.
3. For a failed job, search the worker log for `Job failed`. Jobs are safe to run again.
4. A failed deletion is a legal duty, not only a bug. Fix the cause and queue it again the same day.
