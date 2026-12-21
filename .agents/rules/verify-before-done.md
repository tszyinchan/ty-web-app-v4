---
trigger: model_decision
description: Browser testing & regression playbook — activate ONLY when the user explicitly confirms testing this turn (/verify, test, verify, or run regression).
---

# Verification (user-confirmed only)

This is how Jaxfr is tested. Do **not** add `.spec.ts` / Playwright / Cypress files.

**Run this file only when the user confirmed this turn:** `/verify`, test, verify, or run regression.

Do **not** run it after a coding turn just because the change is high-risk UI/behavior. Recommend testing in one sentence (per `AGENTS.md`) and stop. Do not open a browser or click through the app in that turn.

Routine edits without a confirm: TypeScript + `npm run lint` / logic trace. That is not this file.

## When running (user confirmed)

1. **Precondition (visible dev server & browser):** Confirm `ng serve` is already running in the user's visible terminal (never start a background dev server), and run all browser actions in a visible browser tab/pane that the user can watch.
2. **Invent scenarios** covering: the main path, empty/error/edge states, and other screens that share the same state or components. If the user asked for regression and the feature has `*.regression.md`, follow that script (`.cursor/regression/index.md`).
3. **Run them** in the browser like a user (click, type, submit, navigate). A screenshot alone is not verification.
4. **Put a 驗證報告 in the reply** (Traditional Chinese) **before** the commit-or-keep question (see `.agents/rules/release.md`). Do not say the work is done while any case is Fail. `Needs Super Admin` is not Fail — it is a handoff. Fix real Fails, re-run, update the table.
5. Run `npm run lint` on touched files when practical; include whether it passed.

### Login (Jaxfr is auth-gated)

- If `.cursor/test-credentials.local.json` exists, open `appUrl`, fill **user-a** (USER role) on the login form, submit, then test in that same tab. Use **user-b** only when the scenario needs a second person (e.g. chat). Never put Super Admin in that file.
- If that file is missing, **stop** on the login page and ask in Traditional Chinese: 請在測試瀏覽器分頁登入 USER 測試帳，成功後回「已登入，繼續」。
- Never read passwords from `environment.ts`, `app.constants.ts`, or chat. Never add a skip-auth path.
- If login does not happen, mark authenticated cases **Blocked** — not Pass.

### Role-gated cases (USER vs Super Admin)

Test as a **USER** test account, never as the owner's Super Admin.

- Invent the Super Admin / Admin cases anyway (invite codes, deactivate/delete user, User list for others, etc.).
- **Do not skip them silently.** Put each one in the 驗證報告 with 結果 = `Needs Super Admin` (or `Needs Admin`) and one line of what the user should click.
- Never mark those cases Pass. Never use the owner's Super Admin password.
- If the feature's `*.regression.md` (or the change itself) has **no** Super Admin-only behaviour, do not invent those rows.

### Feature regression playbooks (separate from the above)

**Coding turn (no confirm):** update `*.regression.md` if behaviour changed. An outdated playbook means the change is not done. Do **not** run the script; recommend testing instead.

**When the user asks to run regression:**

- Script path and run order: `.cursor/regression/index.md`. Feature script lives beside the code (`*.regression.md`).
- A **playbook run** that hits Fail: flag it, write the run file under `.cursor/regression/runs/`, **ask the user before changing application code**. Do not "fix while testing."
- A **change you just made** that fails your own **user-confirmed** verification: still fix it and re-run (that is this file's usual rule). The "ask first" rule is for stored playbooks and unexpected Fail, not for the bug you introduced this turn.

## 驗證報告 format

| # | 情境 | 我做了什麼 | 預期 | 實際 | 結果 |
|---|---|---|---|---|---|
| 1 | … | … | … | … | Pass / Fail / Blocked / Needs Super Admin |

Then one line: `N passed, N failed, N blocked, N need Super Admin.` For Blocked or Needs Super Admin, say exactly what the user should click.

## Skip only when (user asked to test, but)

- The change is rules/docs/comments with no app behavior change.
- The user explicitly said not to test this turn.

A coding turn without `/verify` / test / run regression is not a skip — you should not be in this file.

Never invent Pass. If you could not run a case, it is Blocked, not Pass.
