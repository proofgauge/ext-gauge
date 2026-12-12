# Verification notes (2026-12-13)

Everything below was run locally on Linux (Node 24.22.3) before the first release. CI runs the unit tests on Ubuntu, Windows and macOS with Node 20 and 22 ([.github/workflows/ci.yml](../.github/workflows/ci.yml)).

## Unit tests: 44 (`npm test`)

| File | Tests | What it covers |
|---|---|---|
| `test/parsers.test.mjs` | 8 | Chromium MV3 and MV2 manifests, version folders, damaged manifests, Firefox `extensions.json` (built-ins skipped, user-granted permissions, unsigned / foreign installs), VS Code family (index metadata, names from `package.nls.json`, platform folders, leftovers, native files, dependencies), Grok Build plugins (hooks, MCP servers, no secret values), every official Chrome / Firefox permission has a bilingual entry, real-world corpus |
| `test/rules.test.mjs` | 14 | snapshot change rules, edited-snapshot refusal, Open VSX update replay, advisory matching and scope, Deep confirmation / clearing with stub files, user advisory files, infection-trace paths per OS, i18n key and placeholder parity |
| `test/safety.test.mjs` | 4 | decoy-secret home folder (see below) |
| `test/cli.test.mjs` | 12 | exit codes, determinism, snapshot → diff, HTML report escaping and CSP, user advisory lists, `--check-iocs`, location discovery, the `npm start` wizard |
| `test/parity.test.mjs` | 3 | the core bundled into `ext-gauge.html` gives byte-identical reports to the CLI core (sample, Deep sample, text and HTML renderings, both languages); the same files read from disk and from memory give identical reports; the HTML is up to date and offline by construction |
| `test/docs.test.mjs` | 3 | one disclaimer per README matching the tool word for word, beginner guides, MIT and zero dependencies |

## Forbidden files are never opened (decoy test)

`test/safety.test.mjs` builds a fake home folder containing `.ssh/id_ed25519`, `.aws/credentials`, `.npmrc`, `.env`, Chrome `Cookies` / `Login Data` / `Preferences` / `History` / `Local State` / local storage, Firefox `logins.json` / `key4.db` / `cookies.sqlite` / `prefs.js`, Cursor `User/settings.json` and `state.vscdb`, Grok `auth.json` / `config.toml`, and decoy `settings.json` / `.env` / `auth.json` / `.pem` files *inside* an extension folder, each holding a `DECOY-SECRET-…` value. Every file read by Node is recorded (`fs.promises.readFile`, `fs.promises.open`, `fs.readFileSync`, `fs.createReadStream`).

- Quick check: only allow-listed manifest names were opened; no decoy value appeared in the output; the JSON report contains no absolute home path.
- Deep check + `--check-iocs`: program files inside extension folders were fingerprinted, no decoy was opened, a symlink to the SSH key was not followed.
- `--dir` pointed at a Chrome profile, a Chrome user data folder, the home folder, `.ssh` and a Firefox profile: all refused with **zero** files opened, result INCONCLUSIVE (exit 2).

## False alarms

- **Corpus:** 26 public packages (7 VSIX from Open VSX, 12 Chrome Web Store CRX, 7 Firefox XPI), trimmed to the fields ext-gauge reads ([test/data/corpus.json](../test/data/corpus.json)). Result: 0 known malicious, 0 notable, verdict PASS; no permission unknown to ext-gauge. Gaps: three Chrome Web Store downloads (uBlock Origin MV2, Bitwarden, 1Password) came back empty and are not in the corpus.
- **Update replay:** 7 popular editor extensions × 10 consecutive Open VSX versions = 63 real updates ([test/data/openvsx-history.json](../test/data/openvsx-history.json)). 1 of 63 was flagged as a notable change: `ms-python.python` 2025.12.0, which added an extension dependency (it started installing another extension). That is the kind of change the rule exists for.

## Real browser (`npm run e2e`): 25 / 25

Google Chrome 157 (headless) driven over the DevTools protocol, opening `ext-gauge.html` from `file://`: Try sample (verdict, all groups, receipt, sample banner), JA/EN toggle (page language, verdict, disclaimer, buttons), HTML report download (static, no script), snapshot download, folder picker with a real folder (only `package.json` / `extensions.json` read; decoy `settings.json` and `.env` in the folder never read), **profile refusal** (a folder with `Cookies` / `Preferences` / `Login Data` is refused with zero file reads), Firefox file picker, compare with the saved snapshot, zero network requests except the page itself, no console errors or CSP violations.

## offline-proof

PASS for `ext-gauge.html` (14-step scenario, 0 outside requests) and for the CLI HTML report in English and Japanese: [offline-proof-2026-12-13.md](offline-proof-2026-12-13.md).

## Not verified yet

- Real installations on Windows and macOS computers (no real IDE or browser profile was available while building; layouts come from official documentation and source code).
- Grok Build plugins installed from git (only the `Local` registry shape was observed directly).
- The real-browser test in CI runs on Ubuntu only.
