# shopping-list (meal plan app)

## 🔄 Active work

Meal plan app is live and in use. The first 3-week cycle is done; the second started Friday 13 Nov 2026 with Week 1.

1. David is running the plan as it is for a while before tweaking calories or carbs; only make changes he asks for

## Context

- Spec: `SPEC.md`. Plan content: `meal-plan-data.json` (source of truth, bundled into the front end at build).
- Legacy CRUD shopping list is archived: tag and branch `legacy-v1`, data in `archive/`, restore steps in `archive/README.md`.
- D1 (`shopping-list-db`): new tables use the `mp_` prefix (`worker/migrations/`). Legacy `items` is untouched; `settings` and `sessions` still back the PIN login.
- Nothing on the shopping list is editable in the app, by David's choice: every addition (plan or household extras in `meal-plan-data.json` `extras`) goes through Claude so calories stay capped.
- After editing `meal-plan-data.json`, run `scripts/recompute-plan.py`; tests fail if macros, totals or shopping stop adding up.
- Week rules live in `shared/weekState.ts`, used by both the worker (persists the advance) and the front end (display).
- Checks: `npm run build:frontend`, `npm test`, `npm run lint`, `npx tsc -p worker`.
