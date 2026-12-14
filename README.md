# QAlign – AI-generated Playwright tests for Sauce Demo

[![Playwright Tests](https://github.com/irenadubkova-dev/qalign-playwright-tests/actions/workflows/playwright.yml/badge.svg)](https://github.com/irenadubkova-dev/qalign-playwright-tests/actions/workflows/playwright.yml)

The tests in this repo are written by **QAlign**, an AI-assisted QA pipeline I built as the final project of an AI implementer course. QAlign takes a PRD and a functional spec, and goes all the way to runnable Playwright + TypeScript tests. A QA engineer approves every step before the next one starts (human in the loop).

**Live app:** [qalign-hebrew-rightflow-shell.lovable.app](https://qalign-hebrew-rightflow-shell.lovable.app) (Hebrew UI, sign-in required)

## The pipeline

```mermaid
flowchart LR
    A[PRD + Spec] --> B[AI gap analysis<br/>with quote verification]
    B --> C[QA approves gaps]
    C --> D[Risk scoring<br/>likelihood × impact]
    D --> E[STP / STD<br/>test cases]
    E --> F[QA approves STD]
    F --> G[AI writes<br/>Playwright spec]
    G --> H[Make commits to<br/>tests/generated/]
    H --> I[GitHub Actions<br/>runs the tests]
```

| Layer | Tools |
|---|---|
| App (UI) | Lovable, React |
| Data and security | Supabase (Postgres, RLS, SECURITY DEFINER RPC functions) |
| Orchestration | Make (webhooks with a shared secret, a Router, error handlers) |
| AI | OpenAI (JSON output, strict prompts, verified quotes) |
| Automation | Playwright + TypeScript, Page Object Model |
| CI | GitHub Actions |

## Results

| Measure | Result |
|---|---|
| Gap detection on the demo documents | Recall 100%, Precision 89% |
| Security tests (incl. prompt injection) | SEC-01 to SEC-05 passed |
| Latest generated run (34 tests) | 32 passed, 1 known bug, 1 fixme |

**Known bug found by the tests:** with `error_user`, clicking **Finish** does not complete the order (TC-032). The test is marked with `test.fail`, so CI stays green while the bug exists and alerts if it is ever fixed.

**Human review matters:** in one generated run, an AI-written assertion was too strict (it expected a word boundary that the page text doesn't have). I fixed it and added a rule to the generation prompt so it doesn't repeat.

## Repo structure

- `pages/` – hand-written Page Objects with stable `data-test` selectors (`getByTestId`)
- `tests/generated/` – the spec file from the latest QAlign run; each test title starts with its TC code (e.g. `TC-004`) and each group with its PRD requirement (e.g. `PRD-02`)
- `tests/examples/` – a hand-written smoke test that checks the Page Objects against the site
- `.github/workflows/playwright.yml` – runs all tests on every push, including the commits QAlign makes

## Run locally

```bash
npm install
npx playwright install chromium
npx playwright test                 # all tests
npx playwright test tests/generated # the generated run only
npx playwright show-report
```

## Next steps

- Send the Playwright results back to the QAlign STR dashboard automatically
- Generate Page Objects for new sites, so QAlign is not limited to Sauce Demoס