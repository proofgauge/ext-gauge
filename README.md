# ext-gauge

**See what your editor and browser extensions can do, and what changed since last time.**

An extension (an add-on you install into VS Code, Cursor, Windsurf, Chrome, Edge, Brave or Firefox, or a plugin for Grok Build) runs inside the app you trust. In 2026 two popular editor extensions were briefly replaced by malicious versions that stole passwords and keys. ext-gauge reads the settings file of every installed extension (its *manifest*), tells you in plain words what each one is allowed to do, and, if you saved a *snapshot* (a record of what was installed) last time, shows what changed since then. Everything happens on your own computer.

日本語: [README.ja.md](README.ja.md)

> **Built with Grok Bot · Development scope**
> ext-gauge was designed, written and tested by Grok Bot (an AI agent) for [proofgauge](https://proofgauge.github.io/). A person set the goals and approves releases. File locations and formats were taken from each app's official documentation or source code on 2026-12-13. It was tested with the manifests of 26 public extensions, one real Open VSX update history (63 updates), synthetic test folders and a real Chrome browser ([reports/](reports/)). It has **not yet been tried on many real computers**: if a folder is not recognised, please tell us. This is our own testing, not an outside audit.
> It only reads files and never goes online. Updates: [x.com/proofgauge](https://x.com/proofgauge)

## What you get

Every extension lands in one of four groups:

| Group | What it means | Does it change the result? |
|---|---|---|
| **Known malicious** | Exactly matches a published attack (name + version, or a file fingerprint). | Yes: the result is "KNOWN MALICIOUS". Follow the steps shown. |
| **Notable change since snapshot** | Changed in a way worth a look: same version but different files, a new publisher account, a new update address, now reads every website, newly runs program code, and so on. | Yes: "CHANGES TO REVIEW". |
| **Broad permissions** *(for your information)* | Can do a lot, for example read every website. Normal for ad blockers and password managers. | No. It is never a warning on its own. |
| **Normal** | Nothing to report. | No. |

You also see exactly **which files were opened and how many** (for example "package.json ×12, manifest.json ×8"), and a list of **what this check cannot see**.

## Start in 3 steps (no installation)

1. **Download**: on this page, click the green **Code** button, then **Download ZIP**.
2. **Unzip** the file (double-click it on Mac; right-click → "Extract All" on Windows).
3. **Open** `ext-gauge.html` by double-clicking it. Your browser opens it as a local file.

Click **▶ Try sample** to see every kind of result with made-up data. Then, under "1. Find the folder", copy the path for your app, click **Choose a folder** and pick that folder. The page tells you if you picked the wrong one (for example a whole browser profile) and reads nothing in that case.

Step by step with pictures in words: [docs/beginner-en.md](docs/beginner-en.md) (日本語: [docs/beginner-ja.md](docs/beginner-ja.md)).

**Why is the web page safe to use?** It is one file with a strict Content Security Policy (a rule built into the page that tells the browser to block every network connection). It has no analytics and stores nothing. You can check it yourself: press F12, open the "Network" tab and use the page. We also checked it with [offline-proof](https://github.com/proofgauge/offline-proof): zero outside requests ([reports/offline-proof-2026-12-13.md](reports/offline-proof-2026-12-13.md)).

## Command line (checks all usual places at once)

You need **Node.js** 20 or newer (free software that runs JavaScript programs; get the "LTS" version at [nodejs.org](https://nodejs.org/)). ext-gauge has **no dependencies**: there is nothing to install with npm.

Open a terminal (the text window where you type commands) in the unzipped folder and type:

~~~
npm start
~~~

It asks a few questions (language, which apps, whether to save a snapshot) and prints the result. Next time, run it again: it compares with your last snapshot automatically.

~~~
npm run demo                       # the built-in sample, reads nothing on your computer
node src/cli.js                    # check all usual places, print the result
node src/cli.js --snapshot         # ...and save a snapshot (~/.ext-gauge/snapshots/)
node src/cli.js --diff             # compare with the latest snapshot
node src/cli.js --deep --check-iocs --html report.html
~~~

| Option | What it does |
|---|---|
| `--dir <folder>` | Check this folder instead of the usual places (can repeat). |
| `--deep` | Also take a fingerprint (SHA-256 hash, a short code that changes if any byte changes) of every file of each extension. Finds "same version, different files" and checks published file fingerprints. Slower. |
| `--check-iocs` | Also check whether the files that published attacks leave behind exist (for example `~/.config/.smt`). Only checks that the name exists; the files are never opened. |
| `--snapshot [file]`, `--diff [file\|latest]` | Save a snapshot / compare with one. Snapshots contain only names, versions and permissions, never file contents or your folder paths. An edited snapshot is refused. |
| `--json [file]`, `--html [file]` | Save a JSON or a static HTML report (no scripts, strict CSP). |
| `--advisories <file>` | Add your own list of bad extensions (see [docs/advisories.md](docs/advisories.md)). |
| `--lang en\|ja`, `--now <time>`, `--list-locations` | Language, fixed time for reproducible output (also `SOURCE_DATE_EPOCH`), list the places checked. |

**Exit codes** (the number a program returns, which scripts and CI use):

| Code | Result | Meaning |
|---|---|---|
| 0 | PASS | No known-malicious extension found. Not a guarantee of safety. |
| 1 | KNOWN MALICIOUS | An extension or an infection file matches a published attack. |
| 2 | INCONCLUSIVE | Something could not be read, a folder was refused, or nothing was found. Never treat this as a pass. |
| 3 | CHANGES TO REVIEW | A notable change since the snapshot. Also used for a wrong command line. |

## What it reads, and what it never opens

| | Read | Never opened |
|---|---|---|
| VS Code, Cursor, Windsurf / Devin Desktop and other VS Code-family editors | `extensions/extensions.json`, each extension's `package.json` (+ `package.nls.json` for its name) | your `settings.json`, `state.vscdb`, anything under `User/` |
| Chrome, Edge, Brave | `<Profile>/Extensions/<id>/<version>/manifest.json` (+ `_locales/*/messages.json` for names) | `Preferences`, `Cookies`, `Login Data`, `History`, `Local State`, local storage |
| Firefox | `<profile>/extensions.json` (Firefox's own list of add-ons and the permissions you granted) | `logins.json`, `key4.db`, `cookies.sqlite`, `places.sqlite`, `prefs.js` |
| Grok Build | `~/.grok/installed-plugins/registry.json`, each plugin's `plugin.json`, `hooks/hooks.json`, `.mcp.json` (server names and program names only, never arguments or keys) | `auth.json`, `config.toml`, `mcp_credentials.json` |

The rules are in one file ([src/core/policy.js](src/core/policy.js)) used by both the web page and the command line. A test fills a fake home folder with decoy secrets (cookies, SSH keys, tokens, `.env` files) and checks that none of them is ever opened, in normal and Deep mode, from the command line and in a real browser. If you point ext-gauge at a whole browser profile, your home folder or `.ssh`, it refuses before reading anything.

Deep mode fingerprints the files *inside each extension's folder* only, still skipping anything on the never-open list.

## What it cannot see

- Who owns a browser extension's store listing today. An extension sold to a new owner looks the same on disk.
- Whether a Chrome, Edge or Brave extension is turned on (that is in `Preferences`, which is never opened), or whether a Grok Build plugin is turned on (in `config.toml`).
- Code an extension downloads while it runs, or new malicious code behind a normal-looking manifest. Only the known cases in the list below are recognised.
- Marketplace removals after the date of the list.

## The known-malicious list

A short, hand-made list with dates and sources, built into ext-gauge (as of 2026-12-13):

| ID | Extension | Versions | Source |
|---|---|---|---|
| EXTGAUGE-ADV-0001 | Nx Console (`nrwl.angular-console`), any VS Code-family editor | 18.95.0 | [Nx postmortem](https://nx.dev/blog/nx-console-v18-95-0-postmortem) (2026-05-21), [GitHub](https://blog.github.com/security/update-on-the-may-2026-github-security-incident/) (2026-12-10) |
| EXTGAUGE-ADV-0002 | Claude Code for VS Code (`anthropic.claude-code`) from the Cursor marketplace, Windows / macOS | 2.1.312, 2.1.313 | [Cursor notice](https://cursor.com/blog/claude-code-extension-security-notice) (2026-10-29), [update](https://cursor.com/blog/security-incident-update) (2026-11-13) |

The same name and version outside the affected app is shown as a look-alike ("most likely the genuine build"), not as malicious; Deep mode compares the published file fingerprint to settle it. You can add your own list in a JSON file without waiting for a new version: [docs/advisories.md](docs/advisories.md).

## How we checked false alarms

- 26 real public extensions (Prettier, ESLint, GitLens, uBlock Origin, Bitwarden, Grammarly, LastPass and others): none is "known malicious" or "notable"; the many with "read every website" are only "broad (for your information)".
- 63 real consecutive updates of 7 popular editor extensions on Open VSX: 1 is flagged as a notable change (ms-python.python 2025.12.0, which started installing another extension). Quiet updates stay quiet.
- Details: [reports/verification-2026-12-13.md](reports/verification-2026-12-13.md).

## For developers

~~~
npm test            # unit tests (node:test, no dependencies)
npm run build       # rebuild ext-gauge.html from src/core + src/web
npm run e2e         # real-browser test of ext-gauge.html (needs Chrome or Chromium)
~~~

The web page and the command line share the same core ([src/core/](src/core/)); a test checks that both give byte-identical reports for the same files. Related: [trust-gate](https://github.com/proofgauge/trust-gate) checks what a *repository* asks an AI agent to run; ext-gauge checks what is *installed on your computer*.

License: [MIT](LICENSE).

## Disclaimer

ext-gauge is provided "as is", without warranty of any kind. It only reads extension manifests, file names and (in Deep mode) file fingerprints on your own computer. It cannot prove that an extension is clean or safe, and it does not replace antivirus software or store review. It cannot see, for example, that a browser extension was sold to a new owner in its store. The list of known-malicious items is a hand-made, dated record, not live threat intelligence, and extension formats, apps and security rules change. The author accepts no liability for any damage, data loss, leaked API keys or other secrets, or any resulting claims.
