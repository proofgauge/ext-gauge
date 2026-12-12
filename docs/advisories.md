# Advisory lists (adding your own)

ext-gauge ships a short, dated list of known-malicious extensions in [src/core/advisories-data.js](../src/core/advisories-data.js). It is updated by hand, so it is always behind the news. You can add your own list without waiting for a new version:

~~~
node src/cli.js --advisories my-list.json
~~~

In the web page, use **Choose a file** and pick the same JSON file.

## Simple format: a list of extension IDs

The same shape as the VS Code marketplace's list of removed extensions:

~~~json
{ "malicious": ["publisher.extension-name", "another.bad-extension"] }
~~~

Every version of those IDs is then "Known malicious".

## Full format

~~~json
{
  "advisories": [
    {
      "id": "MY-0001",
      "surface": "ide",
      "title": { "en": "Short title", "ja": "短い題名" },
      "match": { "ids": ["publisher.name"], "versions": ["1.2.3"], "apps": ["Cursor"], "platforms": ["win32-x64"] },
      "summary": { "en": "What happened." },
      "remediation": { "en": "What to do." },
      "artifacts": [{ "os": ["linux", "darwin"], "path": "~/.config/bad-file", "strength": "strong" }],
      "sources": [{ "url": "https://example.com/notice", "title": "Vendor notice", "publishedAt": "2026-12-01", "retrievedAt": "2026-12-13" }]
    }
  ]
}
~~~

- `surface`: `ide` (VS Code family), `browser` (Chrome / Edge / Brave / Firefox) or `grok` (Grok Build plugins).
- `match.ids` is required (extension IDs, compared without regard to upper/lower case). `versions`, `apps` and `platforms` are optional and narrow the match. A match outside `apps` / `platforms` is shown as a look-alike, not as malicious.
- `artifacts` are only checked with `--check-iocs`, by existence only (files are never opened). `"strength": "weak"` marks files that are also normal software; they never change the result alone.
- Every entry needs at least one `https://` source with `retrievedAt`. Entries without sources are refused, so the list stays checkable.

Please do not paste lists from unknown sources: a wrong list can mark a good extension as malicious.
