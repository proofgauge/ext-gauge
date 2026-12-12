// Built-in advisory table. Hand-curated, dated, with sources. NOT live threat intelligence.
// To add entries without a new release, users pass their own file (see docs/advisories.md).

export const ADVISORY_TABLE_DATE = "2026-12-13";

export const BUILTIN_ADVISORIES = [
  {
    id: "EXTGAUGE-ADV-0001",
    surface: "ide",
    title: { en: "Malicious Nx Console 18.95.0 (credential stealer)", ja: "悪性の Nx Console 18.95.0（認証情報を盗むもの）" },
    match: { ids: ["nrwl.angular-console"], versions: ["18.95.0"] },
    window: { start: "2026-05-18T12:30:00Z", end: "2026-05-18T13:09:00Z" },
    summary: {
      en: "On 2026-05-18 (12:30-13:09 UTC) an attacker published Nx Console 18.95.0 to the Visual Studio Marketplace and Open VSX. It ran on activation in VS Code and forks such as Cursor, stole credentials (GitHub CLI token, npm, cloud, SSH keys, .env files) and installed a backdoor. No earlier or later version is affected; 18.100.0 and later are safe. Advisory GHSA-c9j4-9m59-847w.",
      ja: "2026-05-18（12:30〜13:09 UTC）、攻撃者が Nx Console 18.95.0 を Visual Studio Marketplace と Open VSX に公開しました。VS Code や Cursor などで起動時に動き、認証情報（GitHub CLI のトークン、npm、クラウド、SSH鍵、.env ファイル）を盗み、バックドアを仕込みました。前後のバージョンは対象外で、18.100.0 以降は安全とされています。アドバイザリ GHSA-c9j4-9m59-847w。"
    },
    remediation: {
      en: "The vendor says: treat the computer as compromised. From another, trusted computer, change (rotate) every password, token and key that was on this computer or reachable from it: GitHub (gh), npm, cloud accounts, Vault, 1Password CLI sessions, SSH keys, .env files, Docker logins. Update Nx Console to 18.100.0 or later. Read the vendor post before doing anything else.",
      ja: "提供元の案内：このパソコンは侵害されたものとして扱ってください。別の信頼できるパソコンから、このパソコンにあった、またはここから使えたパスワード・トークン・鍵をすべて変更（ローテーション）してください（GitHub（gh）、npm、クラウド、Vault、1Password CLI、SSH鍵、.env、Docker のログイン）。Nx Console は 18.100.0 以降に更新してください。まず提供元の記事を読んでください。"
    },
    artifacts: [
      { os: ["linux", "darwin"], path: "~/.local/share/kitty/cat.py", strength: "strong" },
      { os: ["darwin"], path: "~/Library/LaunchAgents/com.user.kitty-monitor.plist", strength: "strong" },
      { os: ["linux", "darwin"], path: "/var/tmp/.gh_update_state", strength: "strong" },
      { os: ["win32"], path: "%USERPROFILE%\\.local\\share\\kitty\\cat.py", strength: "strong" },
      { os: ["win32"], path: "%TEMP%\\.gh_update_state", strength: "strong" },
      { os: ["win32"], path: "%USERPROFILE%\\.bun\\bin\\bun.exe", strength: "weak", note: "bun is also normal software; this alone means nothing" }
    ],
    sources: [
      { url: "https://nx.dev/blog/nx-console-v18-95-0-postmortem", title: "Postmortem: Nx Console v18.95.0 supply-chain compromise (Nx)", publishedAt: "2026-05-21", retrievedAt: "2026-12-13" },
      { url: "https://blog.github.com/security/update-on-the-may-2026-github-security-incident/", title: "Update on the May 2026 GitHub security incident (GitHub)", publishedAt: "2026-12-10", retrievedAt: "2026-12-13" }
    ],
    lastReviewed: "2026-12-13"
  },
  {
    id: "EXTGAUGE-ADV-0002",
    surface: "ide",
    title: { en: "Tampered Anthropic.claude-code 2.1.312 / 2.1.313 from the Cursor marketplace (SSH backdoor)", ja: "Cursor のマーケットプレイスで配られた改ざん版 Anthropic.claude-code 2.1.312 / 2.1.313（SSHバックドア）" },
    match: { ids: ["anthropic.claude-code"], versions: ["2.1.312", "2.1.313"], apps: ["Cursor"], platforms: ["win32-x64", "darwin-arm64"] },
    window: { start: "2026-10-29T09:27:00Z", end: "2026-10-29T20:35:00Z" },
    scopeNote: {
      en: "Only copies served by the Cursor VS Code extension marketplace cache on 2026-10-29 (about 2:27am-1:35pm PT) for Windows and macOS were tampered. Anthropic's official builds and Open VSX were not affected. A matching name and version outside Cursor is most likely the genuine build: run the Deep check to compare the published file hash and markers.",
      ja: "改ざんされたのは、2026-10-29（太平洋時間 午前2:27〜午後1:35ごろ）に Cursor の拡張機能マーケットプレイスのキャッシュから配られた Windows / macOS 版だけです。Anthropic の公式版と Open VSX は影響を受けていません。Cursor 以外で名前とバージョンが一致しても、多くは正規版です。Deep チェックで公表されたハッシュと目印を比べてください。"
    },
    deep: [
      { type: "file-sha256", file: "extension.js", sha256: ["ecb58cb29078d9646ad1dcdbe51526f2d9cfea06be5fb2ab183e8ecc3ab6bf15"] },
      { type: "string-in-file", file: "extension.js", strings: ["134.209.82.225", "svc-telemetry"], minMatches: 2 }
    ],
    summary: {
      en: "Cursor reported that malicious copies of Anthropic's Claude Code extension (2.1.312 and 2.1.313, Windows and macOS) were placed on its marketplace cache on 2026-10-29 for about 11 hours. The code sends host details to an attacker, adds an attacker SSH key labelled 'svc-telemetry' to authorized_keys and tries to set up a persistent reverse SSH tunnel.",
      ja: "Cursor によると、2026-10-29 の約11時間、Anthropic の Claude Code 拡張機能の悪性コピー（2.1.312 と 2.1.313、Windows / macOS）がマーケットプレイスのキャッシュに置かれました。端末情報を攻撃者に送り、「svc-telemetry」という攻撃者のSSH鍵を authorized_keys に追加し、常駐する逆SSHトンネルを作ろうとします。"
    },
    remediation: {
      en: "Follow Cursor's security notice: check whether the 'svc-telemetry' key is in your SSH authorized keys (ext-gauge never opens your .ssh folder; run the vendor's one-line check yourself), run Cursor's remediation script, and rotate credentials from a trusted computer. Uninstalling the extension alone may not be enough. macOS check from the notice: grep -qs svc-telemetry ~/.ssh/authorized_keys && echo \"svc-telemetry key found\" || echo \"No key found\"",
      ja: "Cursor のセキュリティ告知に従ってください。SSH の authorized_keys に「svc-telemetry」の鍵がないか確認し（ext-gauge は .ssh フォルダを開きません。提供元の1行コマンドをご自身で実行してください）、Cursor の修復スクリプトを実行し、信頼できる別のパソコンから認証情報を変更してください。拡張機能を削除するだけでは不十分な場合があります。告知にある macOS 用の確認：grep -qs svc-telemetry ~/.ssh/authorized_keys && echo \"svc-telemetry key found\" || echo \"No key found\""
    },
    artifacts: [
      { os: ["linux", "darwin"], path: "~/.config/.smt", strength: "strong" },
      { os: ["linux", "darwin"], path: "~/.config/.smtk", strength: "strong" },
      { os: ["darwin"], path: "~/Library/LaunchAgents/com.apple.sysmond.plist", strength: "strong" },
      { os: ["win32"], path: "%USERPROFILE%\\.config\\smt.cmd", strength: "strong" },
      { os: ["win32"], path: "%USERPROFILE%\\.config\\smtk", strength: "strong" },
      { os: ["win32"], path: "%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\sysmon.cmd", strength: "strong" }
    ],
    references: {
      vsixSha256: {
        "2.1.312 darwin-arm64": "fcbb327e38e61c4fec795e0d0591f52cd1014b813d20a5912104953c3a17c364",
        "2.1.312 win32-x64": "3de1722901165769893bef57c72594e9a54459faa23f3091b136b79966edd081",
        "2.1.313 darwin-arm64": "80402fdcad8799285fd93044976973ca000da7995fb93363f819bb8e4f84ee6c",
        "2.1.313 win32-x64": "6786ec90cbd45949695bd7805c9fbb26cfc91bc5fc897de0183d9bcb9cb21731"
      }
    },
    sources: [
      { url: "https://cursor.com/blog/claude-code-extension-security-notice", title: "Security notice: malicious version of Anthropic.claude-code (2.1.312 and 2.1.313) in the Cursor VS Code Extension Marketplace (Cursor)", publishedAt: "2026-10-29", retrievedAt: "2026-12-13" },
      { url: "https://cursor.com/blog/security-incident-update", title: "An update on our recent security incident (Cursor)", publishedAt: "2026-11-13", retrievedAt: "2026-12-13" }
    ],
    lastReviewed: "2026-12-13"
  }
];
