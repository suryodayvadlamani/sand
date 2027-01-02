# Suspected data breach

A draft to work from. Have a lawyer confirm the duties and deadlines that apply under India's DPDP Act and Rules before launch.

1. **Contain.** Rotate the exposed secret. Changing `AUTH_SECRET` and emptying the `sessions` table signs everyone out.
2. **Preserve.** Copy logs, traces and `audit_events` somewhere read-only before changing anything else. Write down times as you go.
3. **Scope.** Work out whose data, which fields and for how long. Answers, interviews, profiles and resumes are the most sensitive data Sanvad holds.
4. **Tell people.** The DPDP Act requires notice to the Data Protection Board and to each affected person. Say what happened, what it means for them, what you did and what they should do.
5. **Processors.** If the cause is at Anthropic, the host or the mail provider, open a case with them at once.
6. **Review.** Within a week, write up the cause and the change that stops it happening again.
