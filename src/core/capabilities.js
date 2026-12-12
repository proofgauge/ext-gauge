// Plain-language dictionary of what an extension can do. Tier 3 = very broad, 2 = broad, 1 = narrow.
// Every permission in Chrome's and Firefox's official lists has a row (checked by a test).

function P(tier, en, ja) { return { tier, en, ja }; }

export const BROWSER_PERMISSIONS = {
  // tier 3
  "cookies": P(3, "Can read and change the cookies that keep you signed in, on the sites it can access.", "アクセスできるサイトで、ログイン状態を保つCookieを読み書きできます。"),
  "webRequest": P(3, "Can watch the network requests your browser makes.", "ブラウザの通信（どこに接続したか）を見ることができます。"),
  "webRequestBlocking": P(3, "Can block or change network requests before they are sent.", "通信が送られる前に、止めたり書き換えたりできます。"),
  "webRequestFilterResponse": P(3, "Can read and rewrite what websites send back.", "Webサイトから届く中身を読んだり書き換えたりできます。"),
  "webRequestFilterResponse.serviceWorkerScript": P(3, "Can read and rewrite service-worker scripts that websites send.", "Webサイトから届くサービスワーカーのスクリプトを読み書きできます。"),
  "debugger": P(3, "Can control tabs like developer tools do, including reading everything on the page.", "開発者ツールのようにタブを操作でき、ページの内容をすべて読めます。"),
  "nativeMessaging": P(3, "Can talk to a program installed on your computer, outside the browser's protection.", "ブラウザの保護の外にある、パソコン上のプログラムとやり取りできます。"),
  "proxy": P(3, "Can send all your browsing through a server it chooses.", "すべての通信を、拡張機能が選んだサーバー経由にできます。"),
  "management": P(3, "Can list, turn off or remove your other extensions.", "ほかの拡張機能の一覧を見たり、無効化・削除したりできます。"),
  "userScripts": P(3, "Can run scripts it receives on web pages.", "受け取ったスクリプトをWebページ上で動かせます。"),
  "history": P(3, "Can read and delete your browsing history.", "閲覧履歴を読んだり消したりできます。"),
  "clipboardRead": P(3, "Can read what you copied.", "コピーした内容（クリップボード）を読めます。"),
  "pageCapture": P(3, "Can save complete copies of pages you visit.", "見ているページを丸ごと保存できます。"),
  "desktopCapture": P(3, "Can ask to record your screen or a window.", "画面やウィンドウの録画を求めることができます。"),
  "tabCapture": P(3, "Can record the picture and sound of a tab.", "タブの映像と音声を記録できます。"),
  "webAuthenticationProxy": P(3, "Can stand in for security keys and passkeys on websites.", "Webサイトでのセキュリティキーやパスキーの代わりに応答できます。"),
  "vpnProvider": P(3, "Can create VPN connections (ChromeOS).", "VPN接続を作れます（ChromeOS）。"),
  // tier 2
  "browsingData": P(2, "Can delete your browsing data such as history, cookies and cache.", "履歴・Cookie・キャッシュなどの閲覧データを消せます。"),
  "privacy": P(2, "Can change your browser's privacy settings.", "ブラウザのプライバシー設定を変えられます。"),
  "contentSettings": P(2, "Can change per-site settings such as camera, microphone and JavaScript.", "サイトごとのカメラ・マイク・JavaScriptなどの設定を変えられます。"),
  "certificateProvider": P(2, "Can provide certificates for signing in (ChromeOS).", "ログイン用の証明書を提供できます（ChromeOS）。"),
  "platformKeys": P(2, "Can use certificates stored on the device (ChromeOS).", "端末に保存された証明書を使えます（ChromeOS）。"),
  "enterprise.platformKeys": P(2, "Can create and use keys on managed devices (ChromeOS, admin-installed).", "管理された端末で鍵を作成・利用できます（ChromeOS、管理者が導入）。"),
  "pkcs11": P(2, "Can add security-module drivers (smart cards).", "スマートカードなどのセキュリティモジュールを登録できます。"),
  "declarativeNetRequestWithHostAccess": P(2, "Can block or redirect requests on the sites it can access.", "アクセスできるサイトへの通信を止めたり転送したりできます。"),
  "declarativeNetRequestFeedback": P(2, "Can see which of your requests its blocking rules matched.", "自分のブロックルールに当たった通信を確認できます。"),
  "downloads": P(2, "Can start, list and manage your downloads.", "ダウンロードの開始・一覧・管理ができます。"),
  "downloads.open": P(2, "Can open files you downloaded.", "ダウンロードしたファイルを開けます。"),
  "tabs": P(2, "Can see the address and title of every open tab.", "開いているすべてのタブのアドレスとタイトルを見られます。"),
  "webNavigation": P(2, "Can see the address of each page as you move around.", "ページを移動するたびに、そのアドレスを知ることができます。"),
  "bookmarks": P(2, "Can read and change your bookmarks.", "ブックマークを読んだり変えたりできます。"),
  "topSites": P(2, "Can see the sites you visit most.", "よく見るサイトの一覧を見られます。"),
  "sessions": P(2, "Can see and reopen recently closed tabs and windows.", "最近閉じたタブやウィンドウを見たり開き直したりできます。"),
  "geolocation": P(2, "Can ask for your location.", "位置情報を求めることができます。"),
  "identity": P(2, "Can sign you in to online services with your browser account.", "ブラウザのアカウントでオンラインサービスにログインさせることができます。"),
  "identity.email": P(2, "Can see the email address of your browser account.", "ブラウザのアカウントのメールアドレスを見られます。"),
  "search": P(2, "Can run searches with your search engine.", "検索エンジンで検索を実行できます。"),
  "browserSettings": P(2, "Can change some browser settings.", "一部のブラウザ設定を変えられます。"),
  "scripting": P(2, "Can insert code into pages it has access to.", "アクセスできるページにプログラムを差し込めます。"),
  "readingList": P(2, "Can read and change your reading list.", "リーディングリストを読んだり変えたりできます。"),
  "processes": P(2, "Can see the browser's processes.", "ブラウザのプロセス情報を見られます。"),
  "webRequestAuthProvider": P(2, "Can answer login prompts from proxies and websites.", "プロキシやサイトのログイン要求に応答できます。"),
  "background": P(2, "Can keep running after you close all browser windows.", "ブラウザのウィンドウを全部閉じても動き続けられます。"),
  // tier 1
  "activeTab": P(1, "Can access only the tab you click it on, only when you click.", "クリックしたときに、そのタブにだけアクセスできます。"),
  "declarativeNetRequest": P(1, "Can block requests with rules the browser applies (it does not see the traffic).", "ブラウザが適用するルールで通信を止められます（通信の中身は見ません）。"),
  "storage": P(1, "Stores its own settings.", "自分の設定を保存します。"),
  "unlimitedStorage": P(1, "Can store a lot of its own data.", "自分のデータを多く保存できます。"),
  "alarms": P(1, "Can schedule its own tasks.", "自分の処理を予約できます。"),
  "notifications": P(1, "Can show notifications.", "通知を表示できます。"),
  "contextMenus": P(1, "Adds items to the right-click menu.", "右クリックメニューに項目を追加します。"),
  "menus": P(1, "Adds items to menus.", "メニューに項目を追加します。"),
  "menus.overrideContext": P(1, "Can replace the right-click menu on its own pages.", "自分のページで右クリックメニューを置き換えられます。"),
  "clipboardWrite": P(1, "Can put text into your clipboard.", "クリップボードに書き込めます。"),
  "idle": P(1, "Can tell when you are away from the computer.", "パソコンを使っていないかどうかが分かります。"),
  "offscreen": P(1, "Can use a hidden page for its own work.", "見えないページを使って処理できます。"),
  "sidePanel": P(1, "Can show a side panel.", "サイドパネルを表示できます。"),
  "fontSettings": P(1, "Can change font settings.", "フォント設定を変えられます。"),
  "tabGroups": P(1, "Can organise tab groups.", "タブグループを整理できます。"),
  "tabHide": P(1, "Can hide and show tabs.", "タブを隠したり表示したりできます。"),
  "declarativeContent": P(1, "Can show its button depending on page content, without reading the page.", "ページを読まずに、内容に応じてボタンの表示を切り替えます。"),
  "downloads.ui": P(1, "Can change the download bar.", "ダウンロードバーの表示を変えられます。"),
  "dns": P(1, "Can look up internet addresses.", "インターネットのアドレスを調べられます。"),
  "find": P(1, "Can search for text in pages.", "ページ内の文字を検索できます。"),
  "captivePortal": P(1, "Can tell whether you are behind a Wi-Fi login page.", "Wi-Fiのログイン画面があるかどうかが分かります。"),
  "contextualIdentities": P(1, "Can manage container tabs.", "コンテナタブを管理できます。"),
  "devtools": P(1, "Adds a panel to developer tools.", "開発者ツールにパネルを追加します。"),
  "publicSuffix": P(1, "Can look up domain suffix rules.", "ドメインの区切りルールを調べられます。"),
  "theme": P(1, "Can change the browser theme.", "ブラウザのテーマを変えられます。"),
  "power": P(1, "Can keep the computer from sleeping.", "パソコンがスリープしないようにできます。"),
  "tts": P(1, "Can read text aloud.", "文字を読み上げられます。"),
  "ttsEngine": P(1, "Can provide a text-to-speech voice.", "読み上げの音声を提供できます。"),
  "gcm": P(1, "Can receive push messages from its server.", "自分のサーバーからプッシュ通知を受け取れます。"),
  "favicon": P(1, "Can show site icons.", "サイトのアイコンを表示できます。"),
  "loginState": P(1, "Can tell whether you are signed in to the device (ChromeOS).", "端末にログインしているかが分かります（ChromeOS）。"),
  "printing": P(1, "Can send print jobs.", "印刷を送れます。"),
  "printerProvider": P(1, "Can provide printers.", "プリンターを提供できます。"),
  "printingMetrics": P(1, "Can see printing history (ChromeOS, admin-installed).", "印刷履歴を見られます（ChromeOS、管理者が導入）。"),
  "documentScan": P(1, "Can use document scanners.", "スキャナーを使えます。"),
  "fileBrowserHandler": P(1, "Adds actions to the file browser (ChromeOS).", "ファイルブラウザに操作を追加します（ChromeOS）。"),
  "fileSystemProvider": P(1, "Can provide file systems (ChromeOS).", "ファイルシステムを提供できます（ChromeOS）。"),
  "accessibilityFeatures.read": P(1, "Can read accessibility settings.", "アクセシビリティ設定を読めます。"),
  "accessibilityFeatures.modify": P(1, "Can change accessibility settings.", "アクセシビリティ設定を変えられます。"),
  "audio": P(1, "Can see audio devices (ChromeOS).", "オーディオ機器の情報を見られます（ChromeOS）。"),
  "system.cpu": P(1, "Can see CPU information.", "CPUの情報を見られます。"),
  "system.display": P(1, "Can see display information.", "ディスプレイの情報を見られます。"),
  "system.memory": P(1, "Can see memory information.", "メモリの情報を見られます。"),
  "system.storage": P(1, "Can see storage devices.", "ストレージ機器の情報を見られます。"),
  "runtime": P(1, "Uses basic extension features.", "拡張機能の基本機能を使います。"),
  "enterprise.deviceAttributes": P(1, "Can read device attributes (ChromeOS, admin-installed).", "端末の属性を読めます（ChromeOS、管理者が導入）。"),
  "enterprise.hardwarePlatform": P(1, "Can read the device maker and model (admin-installed).", "端末のメーカーと機種を読めます（管理者が導入）。"),
  "enterprise.networkingAttributes": P(1, "Can read network details (ChromeOS, admin-installed).", "ネットワークの情報を読めます（ChromeOS、管理者が導入）。")
};

/** Capabilities that are not single permission names. */
export const OTHER_CAPS = {
  "hosts:all-sites": P(3, "Can read and change every website you open, including pages where you are signed in.", "開いたすべてのWebサイトを読み書きできます（ログイン中のページも含みます）。"),
  "hosts:files": P(3, "Can read local files you open in the browser (file://).", "ブラウザで開いたパソコン内のファイルを読めます（file://）。"),
  "host:domain": P(2, "Can read and change pages on {host} and all its subdomains.", "{host} とそのサブドメインのページを読み書きできます。"),
  "host:site": P(1, "Can read and change pages on {host}.", "{host} のページを読み書きできます。"),
  "overrides:search": P(3, "Can change your search engine.", "検索エンジンを変えられます。"),
  "overrides:homepage": P(3, "Can change your home page or start pages.", "ホームページや起動時のページを変えられます。"),
  "overrides:newtab": P(2, "Replaces your new-tab page.", "新しいタブのページを置き換えます。"),
  "overrides:history": P(2, "Replaces your history page.", "履歴ページを置き換えます。"),
  "overrides:bookmarks": P(2, "Replaces your bookmarks page.", "ブックマークページを置き換えます。"),
  "external:all-sites": P(3, "Any website can send messages to this extension.", "どのWebサイトからでもこの拡張機能にメッセージを送れます。"),
  "external:sites": P(2, "Some websites can send messages to this extension: {hosts}.", "一部のWebサイトがこの拡張機能にメッセージを送れます: {hosts}"),
  "csp:loose": P(2, "Its security rules allow running code from strings or from the internet (older format).", "文字列やインターネット上のコードを実行できる設定になっています（古い形式）。"),
  "updates:self-hosted": P(2, "Gets updates from its own server ({host}), not from a store.", "ストアではなく独自のサーバー（{host}）から更新を受け取ります。"),
  "updates:none": P(2, "Not installed from a store (no update address). Developer, company or manual install.", "ストアから入れたものではありません（更新先なし）。開発用・会社配布・手動インストールのいずれかです。"),
  "ide:mcp-servers": P(3, "Registers MCP servers for your AI agent: the agent may be able to run tools it provides.", "AIエージェント用のMCPサーバーを登録します。エージェントがその道具を使える場合があります。"),
  "ide:ai-tools": P(2, "Adds tools or chat participants to the editor's AI chat.", "エディタのAIチャットに道具や参加者を追加します。"),
  "ide:runs-programs": P(2, "Can start extra programs for debugging, tasks or language features.", "デバッグ・タスク・言語機能のために別のプログラムを起動できます。"),
  "ide:auth": P(2, "Can sign you in to an online service and keep that login.", "オンラインサービスにログインさせ、その状態を保持できます。"),
  "ide:terminal": P(2, "Adds terminal profiles (can start shells).", "ターミナルの種類を追加します（シェルを起動できます）。"),
  "ide:dependency": P(2, "Requires or installs another extension: {id}.", "別の拡張機能を必要とする、または一緒に入れます: {id}"),
  "ide:native": P(2, "Contains a native program file: {file}.", "ネイティブのプログラムファイルを含みます: {file}"),
  "ide:sideloaded": P(2, "Installed from a file (VSIX), not from a marketplace.", "マーケットプレイスではなくファイル（VSIX）から入れられています。"),
  "grok:hook": P(3, "Runs commands automatically on the '{event}' event.", "「{event}」のタイミングで自動的にコマンドを実行します。"),
  "grok:mcp": P(3, "Starts or connects a tool server (MCP) for the AI agent: {target}.", "AIエージェント用の道具サーバー（MCP）を起動・接続します: {target}"),
  "grok:lsp": P(2, "Starts a language server program.", "言語サーバーのプログラムを起動します。"),
  "grok:skills": P(2, "Adds {count} skill folder(s): instructions that steer the AI.", "スキル（AIへの指示）を {count} 個追加します。"),
  "grok:agents": P(2, "Adds agent definitions.", "エージェントの定義を追加します。"),
  "grok:commands": P(2, "Adds slash commands.", "スラッシュコマンドを追加します。"),
  "firefox:unsigned": P(2, "Not signed by Mozilla (signature missing or broken).", "Mozilla の署名がありません（署名なし、または壊れています）。"),
  "firefox:foreign": P(2, "Installed by another program on this computer, not from inside Firefox.", "Firefox の中からではなく、パソコン上の別のプログラムによって入れられました。")
};

/** Dictionary entry for a permission name, or null (safe for names like "constructor"). */
export function permEntry(name) {
  return Object.prototype.hasOwnProperty.call(BROWSER_PERMISSIONS, name) ? BROWSER_PERMISSIONS[name] : null;
}

const AI_CONTRIB = ["languageModelTools", "languageModelToolSets", "chatParticipants", "languageModelChatProviders", "chatSkills"];
const RUNNER_CONTRIB = ["debuggers", "typescriptServerPlugins", "taskDefinitions"];

export function ideContributionCaps(contribKeys) {
  const caps = [];
  const set = new Set(contribKeys);
  if (set.has("mcpServerDefinitionProviders")) caps.push({ id: "ide:mcp-servers", tier: 3 });
  if (AI_CONTRIB.some((k) => set.has(k))) caps.push({ id: "ide:ai-tools", tier: 2 });
  if (RUNNER_CONTRIB.some((k) => set.has(k))) caps.push({ id: "ide:runs-programs", tier: 2 });
  if (set.has("authentication")) caps.push({ id: "ide:auth", tier: 2 });
  if (set.has("terminal")) caps.push({ id: "ide:terminal", tier: 2 });
  return caps;
}

/** Classify one match pattern. Returns null for patterns that are not host patterns. */
export function classifyHostPattern(pattern) {
  if (typeof pattern !== "string") return null;
  const p = pattern.trim();
  if (p === "<all_urls>") return { cls: "all" };
  const m = /^(\*|https?|wss?|ftp|file|urn|chrome|moz-extension|chrome-extension):\/\/([^\/]*)(\/.*)?$/i.exec(p);
  if (!m) return null;
  const scheme = m[1].toLowerCase(), host = m[2].toLowerCase();
  if (scheme === "file") return { cls: "files" };
  if (scheme === "chrome" || scheme === "moz-extension" || scheme === "chrome-extension" || scheme === "urn") return { cls: "special", host: host };
  if (host === "*" || host === "") return { cls: "all" };
  if (host.startsWith("*.")) return { cls: "domain", host: host.slice(2) };
  return { cls: "site", host: host };
}

export function isHostPattern(s) { return classifyHostPattern(s) !== null; }

/** Turn host patterns into capability entries. */
export function hostCaps(patterns) {
  const out = [];
  let all = false, files = false;
  const domains = new Set(), sites = new Set();
  for (const p of patterns) {
    const c = classifyHostPattern(p);
    if (!c) continue;
    if (c.cls === "all") all = true;
    else if (c.cls === "files") files = true;
    else if (c.cls === "domain") domains.add(c.host);
    else if (c.cls === "site") sites.add(c.host);
  }
  if (all) out.push({ id: "hosts:all-sites", tier: 3 });
  if (files) out.push({ id: "hosts:files", tier: 3 });
  if (!all) {
    for (const d of Array.from(domains).sort()) out.push({ id: "host:domain:" + d, tier: 2 });
    for (const s of Array.from(sites).sort()) if (!domains.has(s)) out.push({ id: "host:site:" + s, tier: 1 });
  }
  return out;
}

/** Tier and text for a capability id (such as "perm:cookies" or "host:site:github.com"). */
export function capInfo(id) {
  const vars = {};
  let key = id;
  if (id.startsWith("perm:")) {
    const name = id.slice(5);
    const e = permEntry(name);
    if (e) return { tier: e.tier, en: e.en, ja: e.ja, known: true };
    return { tier: 1, en: "Permission not known to this version of ext-gauge: " + name, ja: "このバージョンの ext-gauge が知らない権限です: " + name, known: false };
  }
  if (id.startsWith("optional:")) {
    const name = id.slice(9);
    return { tier: 0, en: "May ask for this later (not granted now): " + name, ja: "あとで許可を求める場合があります（今は未許可）: " + name, known: true };
  }
  const parts = id.split(":");
  if (id.startsWith("host:domain:")) { key = "host:domain"; vars.host = parts.slice(2).join(":"); }
  else if (id.startsWith("host:site:")) { key = "host:site"; vars.host = parts.slice(2).join(":"); }
  else if (id.startsWith("ide:dep:") || id.startsWith("ide:pack:")) { key = "ide:dependency"; vars.id = parts.slice(2).join(":"); }
  else if (id.startsWith("ide:native:")) { key = "ide:native"; vars.file = parts.slice(2).join(":"); }
  else if (id.startsWith("grok:hook:")) { key = "grok:hook"; vars.event = parts.slice(2).join(":"); }
  else if (id.startsWith("grok:mcp:")) { key = "grok:mcp"; vars.target = parts.slice(2).join(":"); }
  else if (id.startsWith("grok:skills:")) { key = "grok:skills"; vars.count = parts[2]; }
  else if (id.startsWith("updates:self-hosted:")) { key = "updates:self-hosted"; vars.host = parts.slice(2).join(":"); }
  else if (id.startsWith("external:sites:")) { key = "external:sites"; vars.hosts = parts.slice(2).join(":"); }
  const e = Object.prototype.hasOwnProperty.call(OTHER_CAPS, key) ? OTHER_CAPS[key] : null;
  if (!e) return { tier: 1, en: id, ja: id, known: false };
  return { tier: e.tier, en: fillVars(e.en, vars), ja: fillVars(e.ja, vars), known: true };
}

export function fillVars(s, vars) {
  return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] !== undefined ? String(vars[k]) : m; });
}
