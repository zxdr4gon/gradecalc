# GradeCalc

See your current grade and the score you need on upcoming work. Static site, no account, data stays in the browser.

## Develop

    npm install
    npm run dev        # http://localhost:5173/gradecalc/
    npm test           # unit and integration tests
    npm run lint
    npm run build      # type check + production build in dist/
    npx playwright install chromium   # once
    npm run test:e2e

## Deploy (GitHub Pages)

1. In the repository, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**.
   Do this before pushing: the new `index.html` only works once built.
2. Push to `main`. `.github/workflows/deploy.yml` lints, tests, builds and publishes.

## Layout

    src/domain/      types, input parsing, grade math (pure functions)
    src/storage/     persistence and the gradeCalc.v1 migration
    src/app/         app state and screen
    src/components/  UI pieces
    tests/, e2e/     tests (e2e/legacy-v1.html is the old app, used to test migration)

## How grades are calculated

- Weighted: each category is earned ÷ possible; weights are rescaled over categories that have points.
- Total points: all earned ÷ all possible.
- Required score: the single percentage that, scored on every unsolved assignment, reaches the target.
  Needed scores round up and promised grades round down.
- Blank and invalid inputs are never treated as zero.

## Data

Saved under `gradeCalc.v2`. Data from the old site (`gradeCalc.v1`) is converted on first load and the original is left untouched.
