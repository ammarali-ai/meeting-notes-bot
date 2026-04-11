# Roadmap — Multi-tenant SaaS mode

Turn the single-tenant bot into a billable SaaS with per-guild config.

## TODO
- [ ] Replace in-memory state with Postgres (`guilds`, `usage`, `plans` tables).
- [ ] Stripe checkout + webhook for subscription lifecycle.
- [ ] Usage tiers: free = 10 summaries/month, pro = unlimited.
- [ ] `/setup` slash command to configure per-guild log channel + language.
- [ ] Daily usage aggregation job.
- [ ] Tenant-scoped n8n sub-workflow via execution data.
