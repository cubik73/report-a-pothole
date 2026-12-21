# Report a pothole

A demo multi-page form built with GOV.UK Frontend, Nunjucks, Express and TypeScript.

It is a portfolio project, not a government service. Reports are not sent to anyone. It uses Arial and a plain header, because GDS Transport and the GOV.UK logo are only for services on GOV.UK.

## Run it

Needs Node.js 22 or later.

    npm install
    npm run dev

Then open http://localhost:3000.

## What it does

- Asks one question per page, then shows a check your answers page and a confirmation.
- Validates on the server, with an error summary that links to each field.
- Sends people who skip ahead back to the first unanswered question.
- Fills in optional coordinates from the device's location or a photo. The photo is read in the browser and never uploaded.
- Works without JavaScript, apart from those two shortcuts.

## Test it

    npx playwright install chromium
    npm test

This runs the typecheck, the validation unit tests, and Playwright tests at desktop and mobile sizes. The Playwright tests check each page and its error state with axe-core against WCAG 2.2 AA rules. Automated checks find only some accessibility problems, so they do not replace testing with a keyboard and screen readers. GitHub Actions runs the same checks.

## Design decisions

- **No conditional radios.** GOV.UK Frontend adds `aria-expanded` to radios that reveal a field, which axe-core reports as a critical failure. The email question is a single optional field instead.
- **No `accept` attribute on the photo input.** `image/*` makes some phones remove the location from the photo.
- **Sessions are in memory.** Answers are deleted when the report is sent, and sessions expire after an hour. Running more than one process would need a shared session store.

## Settings

| Variable | Use |
| --- | --- |
| `PORT` | Port to listen on. Defaults to 3000. |
| `SESSION_SECRET` | Signs the session cookie. Random on each start if not set. |
| `NODE_ENV` | `production` sends the cookie over HTTPS only and trusts one proxy. |
