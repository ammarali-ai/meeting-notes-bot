# Roadmap — Smart Reminders

Daily reminder job that DMs action-item owners about due or overdue tasks.

## TODO
- [ ] New n8n workflow `reminders.json`: cron `0 8 * * *`.
- [ ] Read `ActionItems` sheet; filter `status = open AND due_date <= today`.
- [ ] Resolve Discord user ID for each owner (cache map in the bot).
- [ ] DM each owner: "You have N tasks due today/overdue".
- [ ] Mark a reminder timestamp column to avoid repeat pings on the same day.
