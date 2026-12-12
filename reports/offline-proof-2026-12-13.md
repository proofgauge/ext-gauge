# offline-proof check of ext-gauge (2026-12-13)

ext-gauge says its web page and its HTML reports never contact anything outside your computer. We checked that with our own tool [offline-proof](https://github.com/proofgauge/offline-proof) (0.1.0, commit `d34c28b`), which opens a page in a real browser (Playwright Chromium 160.0.8195.19) twice, once normally and once offline, and records every network request.

| Page checked | What was done | offline-proof verdict | Outside requests (normal / offline) | JavaScript errors | Steps OK |
|---|---|---|---|---|---|
| `ext-gauge.html` (sha256 `e235d81c…`) | [scenario](scenarios/ext-gauge-html.json): Try sample, switch to Japanese and back, save HTML report, save snapshot, save JSON report, start over, pick a Firefox `extensions.json`, start over, pick an extensions folder | PASS | 0 / 0 | 0 / 0 | 14 / 14 (both passes), 3 downloads each |
| CLI HTML report, English (`--demo --html`) | page start-up and idle | PASS | 0 / 0 | 0 / 0 | – |
| CLI HTML report, Japanese (`--demo --html --lang ja`) | page start-up and idle | PASS | 0 / 0 | 0 / 0 | – |

Notes from offline-proof (informational): the pages declare a Content Security Policy with `default-src 'none'` / `connect-src 'none'`; some outside host names appear as plain text or links (advisory sources, proofgauge links, store update addresses inside the sample data) and none of them was contacted.

offline-proof covers what was observed during these runs, not every possible use. The web page has no code that can open a network connection (a test checks that `src/web/app.js` uses no `fetch`, `XMLHttpRequest`, `WebSocket`, storage or HTML-injection APIs), and the CSP would block one anyway.

## Reproduce

~~~
npm run build
SOURCE_DATE_EPOCH=1765616400 node src/cli.js --demo --html demo-en.html
# in a checkout of github.com/proofgauge/offline-proof:
node dist/cli.js <path>/ext-gauge.html --scenario <path>/reports/scenarios/ext-gauge-html.json --report all
node dist/cli.js <path>/demo-en.html --report all
~~~
