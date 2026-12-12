// ext-gauge web app. Uses only the bundled core (ExtGaugeCore). No network, no storage, textContent only.
(function () {
  "use strict";
  var C = ExtGaugeCore;
  var state;
  function fresh() {
    return { entries: {}, targets: [], picks: 0, previous: null, previousLabel: "", extra: [], userFiles: [], sample: false, result: null, ownFiles: {}, pendingApp: null };
  }
  state = fresh();
  var lang = (navigator.language || "en").toLowerCase().indexOf("ja") === 0 ? "ja" : "en";
  function $(id) { return document.getElementById(id); }
  function T(k, v) { return C.t(lang, k, v); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function setStatus(msg, isErr) { var s = $("status"); s.textContent = msg || ""; s.className = "status" + (isErr ? " err" : ""); }

  function detectOs() {
    var p = ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "").toLowerCase();
    if (p.indexOf("win") === 0) return "win32";
    if (p.indexOf("mac") === 0) return "darwin";
    return "linux";
  }

  function applyStatic() {
    document.documentElement.lang = lang;
    var nodes = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = T(nodes[i].getAttribute("data-i18n"));
    $("lang-toggle").textContent = lang === "ja" ? "English" : "日本語";
    $("disclaimer-text").textContent = C.DISCLAIMER[lang];
    $("ver").textContent = "v" + C.TOOL.version;
    renderPaths();
    if (state.result) renderReport();
  }

  function copyText(text, btn) {
    function done() { btn.textContent = T("ui.copied"); setTimeout(function () { btn.textContent = T("ui.copy"); }, 1500); }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.className = "offscreen";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { /* ignore */ }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  }

  function renderPaths() {
    var os = $("os").value;
    $("hidden-tip").textContent = T("ui.hidden." + os);
    var box = $("paths");
    clear(box);
    C.pickGuide(os).forEach(function (row) {
      var r = el("div", "pathrow");
      r.appendChild(el("span", "app", row.app));
      r.appendChild(el("code", null, row.pick));
      var copy = el("button", null, T("ui.copy"));
      copy.type = "button";
      copy.addEventListener("click", function () { copyText(row.pick, copy); });
      var choose = el("button", "primary", row.file ? T("ui.pickFile") : T("ui.pickFolder"));
      choose.type = "button";
      choose.setAttribute("data-app", row.app);
      choose.addEventListener("click", function () { state.pendingApp = row.app.indexOf("Windsurf") === 0 ? "Windsurf" : row.app; (row.file ? $("file-input") : $("dir-input")).click(); });
      r.appendChild(copy);
      r.appendChild(choose);
      box.appendChild(r);
    });
  }

  // ---- picking ----
  function refusedByNames(topNames, topDirsWithChildren) {
    var markers = C.detectProfileRoot(topNames);
    if (!markers.length && topDirsWithChildren.some(function (n) { return C.isChromiumProfileName(n); })) markers = ["browser user data folder"];
    return markers;
  }

  function addFolder(rootName, files) {
    // files: [{ rel: "sub/file", file: File }] relative to rootName. Names only so far; nothing has been read.
    var top = {}, topDirs = {};
    files.forEach(function (f) { var segs = f.rel.split("/"); top[segs[0]] = true; if (segs.length > 1) topDirs[segs[0]] = true; });
    var markers = refusedByNames(Object.keys(top), Object.keys(topDirs));
    if (markers.length) { setStatus(T("ui.refused", { markers: markers.join(", ") }), true); return false; }
    state.picks++;
    var prefix = "pick" + state.picks + "/" + rootName;
    files.forEach(function (f) { state.entries[prefix + "/" + f.rel] = f.file; });
    var app = state.pendingApp;
    state.targets.push({ path: prefix, kind: "auto", app: app || null, label: app || rootName });
    state.pendingApp = null;
    return true;
  }

  function addSingleFile(file) {
    var name = String(file.name || "");
    if (C.isDeniedPath(name)) { setStatus(T("ui.refused", { markers: name }), true); return Promise.resolve(false); }
    if (name.toLowerCase() === "extensions.json") {
      state.picks++;
      var p = "pick" + state.picks + "/extensions.json";
      state.entries[p] = file;
      var app = state.pendingApp || "Firefox";
      state.targets.push({ path: p, kind: "auto", app: app, label: app });
      state.pendingApp = null;
      return Promise.resolve(true);
    }
    if (!/\.json$/i.test(name)) { setStatus(T("ui.unknownPick", { name: name }), true); return Promise.resolve(false); }
    return file.text().then(function (txt) {
      var pj = C.parseJsonText(txt);
      if (!pj.ok) { setStatus(T("ui.unknownPick", { name: name }), true); return false; }
      if (pj.value && pj.value.schema === C.SNAPSHOT_SCHEMA) return useSnapshot(pj.value, name);
      var r = C.parseAdvisoryFile(pj.value, name);
      if (!r.advisories.length) { setStatus(T("ui.advBad", { error: r.errors.join("; ") }), true); return false; }
      state.ownFiles["advisory list (yours)"] = (state.ownFiles["advisory list (yours)"] || 0) + 1;
      state.extra = state.extra.concat(r.advisories);
      state.userFiles.push(name + " (" + r.advisories.length + ")");
      setStatus(T("ui.advLoaded", { n: r.advisories.length, file: name }));
      return true;
    });
  }

  function useSnapshot(value, name) {
    var rs = C.readSnapshot(value);
    if (!rs.ok) { setStatus(T("ui.snapshotBad"), true); return false; }
    state.ownFiles["ext-gauge snapshot"] = (state.ownFiles["ext-gauge snapshot"] || 0) + 1;
    state.previous = rs.snapshot;
    state.previousLabel = C.fmtTime(rs.snapshot.createdAt);
    return true;
  }

  function fromFileList(list) {
    var files = Array.prototype.slice.call(list || []);
    if (!files.length) return false;
    var groups = {};
    files.forEach(function (f) {
      var rp = String(f.webkitRelativePath || f.name);
      var i = rp.indexOf("/");
      var root = i === -1 ? "" : rp.slice(0, i);
      if (!groups[root]) groups[root] = [];
      groups[root].push({ rel: i === -1 ? rp : rp.slice(i + 1), file: f });
    });
    var ok = false;
    Object.keys(groups).forEach(function (root) { if (addFolder(root || "folder", groups[root])) ok = true; });
    return ok;
  }

  function readAllEntries(dirEntry) {
    return new Promise(function (resolve) {
      var reader = dirEntry.createReader(), all = [];
      function next() { reader.readEntries(function (batch) { if (!batch.length) resolve(all); else { all = all.concat(Array.prototype.slice.call(batch)); next(); } }, function () { resolve(all); }); }
      next();
    });
  }

  function walkDropped(dirEntry) {
    // Look at the top level names first; refuse before going deeper.
    return readAllEntries(dirEntry).then(function (top) {
      var names = top.map(function (e) { return e.name; });
      var dirs = top.filter(function (e) { return e.isDirectory; }).map(function (e) { return e.name; });
      var markers = refusedByNames(names, dirs);
      if (markers.length) { setStatus(T("ui.refused", { markers: markers.join(", ") }), true); return false; }
      var files = [];
      function walk(entries, prefix) {
        return entries.reduce(function (p, e) {
          return p.then(function () {
            if (files.length > 50000) return null;
            if (e.isFile) return new Promise(function (res) { e.file(function (f) { files.push({ rel: prefix + e.name, file: f }); res(); }, function () { res(); }); });
            if (e.isDirectory) return readAllEntries(e).then(function (kids) { return walk(kids, prefix + e.name + "/"); });
            return null;
          });
        }, Promise.resolve());
      }
      return walk(top, "").then(function () { return addFolder(dirEntry.name, files); });
    });
  }

  // ---- running ----
  function nowIso() { return new Date().toISOString().replace(/\.\d{3}Z$/, "Z"); }

  function run() {
    if (!state.sample && !state.targets.length) { setStatus(T("ui.nothingYet")); return Promise.resolve(); }
    setStatus(T("ui.working"));
    var deep = $("deep").checked;
    var p;
    if (state.sample) p = C.runSample({ deep: deep, extraAdvisories: state.extra, userAdvisoryFiles: state.userFiles });
    else {
      var receipt = C.newReceipt();
      Object.keys(state.ownFiles).forEach(function (k) { receipt.opened[k] = state.ownFiles[k]; });
      p = C.runCheck({ fs: C.memoryFs(state.entries), targets: state.targets, deep: deep, extraAdvisories: state.extra, userAdvisoryFiles: state.userFiles, previous: state.previous, receipt: receipt, now: nowIso() });
    }
    return p.then(function (r) {
      state.result = r;
      renderReport();
      $("results").hidden = false;
      setStatus(state.previous && !state.sample ? T("ui.snapshotLoaded", { date: state.previousLabel }) : "");
      $("results").scrollIntoView({ block: "start" });
    }, function (e) { setStatus(String(e && e.message || e), true); });
  }

  // ---- report ----
  function li(text, cls) { return el("li", cls, text); }
  function itemNode(it, view) {
    var d = el("div", "item b-" + it.bucket);
    d.appendChild(el("h3", null, it.icon + " " + it.heading));
    d.appendChild(el("div", "muted", it.sub));
    if (it.summary.length) { var ul = el("ul"); it.summary.forEach(function (s) { ul.appendChild(li(s.text, "s-" + s.sev)); }); d.appendChild(ul); }
    it.todo.forEach(function (td) { d.appendChild(el("div", "todo", "→ " + td)); });
    if (it.sources.length) {
      var src = el("div", "muted small", view.labels.sources + ": ");
      it.sources.forEach(function (s, i) {
        if (i) src.appendChild(document.createTextNode(" · "));
        var a = el("a", null, s.title); a.href = /^https:\/\//.test(s.url) ? s.url : "#"; a.rel = "noopener noreferrer";
        src.appendChild(a);
        if (s.date) src.appendChild(document.createTextNode(" (" + s.date + ")"));
      });
      d.appendChild(src);
    }
    var det = el("details"); det.appendChild(el("summary", null, view.labels.details));
    if (it.facts.length) { var fu = el("ul"); it.facts.forEach(function (f) { fu.appendChild(li(f)); }); det.appendChild(fu); }
    if (it.caps.length) { det.appendChild(el("div", null, view.labels.caps)); var cu = el("ul"); it.caps.forEach(function (c) { cu.appendChild(li(c.text, c.tier >= 3 ? "t3" : "")); }); det.appendChild(cu); }
    var tb = el("table");
    it.details.forEach(function (row) { var tr = el("tr"); tr.appendChild(el("td", null, row[0])); tr.appendChild(el("td", null, row[1])); tb.appendChild(tr); });
    det.appendChild(tb);
    d.appendChild(det);
    return d;
  }

  function renderReport() {
    var view = C.buildView(state.result.report, lang, { context: "web" });
    var box = $("report");
    clear(box);
    if (view.sampleBanner) box.appendChild(el("p", "banner", view.sampleBanner));
    var v = el("section", "verdict v-" + view.verdict.code);
    v.id = "verdict";
    v.appendChild(el("div", "label", view.verdict.label));
    v.appendChild(el("div", null, view.verdict.sentence));
    v.appendChild(el("div", "muted", view.counts));
    box.appendChild(v);
    view.sections.forEach(function (sec) {
      box.appendChild(el("h2", null, sec.icon + " " + sec.title + " (" + sec.items.length + ")"));
      box.appendChild(el("p", "muted small", sec.help));
      sec.items.forEach(function (it) { box.appendChild(itemNode(it, view)); });
    });
    var c = view.changes;
    box.appendChild(el("h2", null, c.title || c.text));
    if (c.title) {
      if (c.lines.length) { var ul = el("ul"); c.lines.forEach(function (x) { ul.appendChild(li("[" + x.sevLabel + "] " + x.who + ": " + x.text, "s-" + x.sev)); }); box.appendChild(ul); }
      if (c.text) box.appendChild(el("p", null, c.text));
      if (c.quiet.length) { var qd = el("details"); qd.appendChild(el("summary", null, view.labels.details)); var qu = el("ul"); c.quiet.forEach(function (x) { qu.appendChild(li(x.who + ": " + x.text)); }); qd.appendChild(qu); box.appendChild(qd); }
      if (c.note) box.appendChild(el("p", "muted small", c.note));
    }
    box.appendChild(el("h2", null, view.targets.title));
    var tu = el("ul"); view.targets.lines.forEach(function (x) { tu.appendChild(li(x.text)); }); box.appendChild(tu);
    box.appendChild(el("h2", null, view.receipt.title));
    var rp = el("p", null, view.receipt.text); rp.id = "receipt"; box.appendChild(rp);
    box.appendChild(el("h2", null, view.iocs.title));
    var iu = el("ul"); view.iocs.lines.forEach(function (x) { iu.appendChild(li(x)); }); box.appendChild(iu);
    box.appendChild(el("p", "muted small", view.advisoryTable));
    box.appendChild(el("h2", null, view.notVisible.title));
    var nu = el("ul"); view.notVisible.lines.forEach(function (x) { nu.appendChild(li(x)); }); box.appendChild(nu);
  }

  function stamp() { return nowIso().replace(/[-:]/g, "").replace("T", "-").replace("Z", ""); }
  function download(name, text, type) {
    var url = URL.createObjectURL(new Blob([text], { type: type }));
    var a = document.createElement("a");
    a.href = url; a.download = name; a.className = "offscreen";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }

  // ---- wiring ----
  function init() {
    $("os").value = detectOs();
    $("os").addEventListener("change", renderPaths);
    $("lang-toggle").addEventListener("click", function () { lang = lang === "ja" ? "en" : "ja"; applyStatic(); });
    $("try-sample").addEventListener("click", function () { state = fresh(); state.sample = true; run(); });
    $("check-mine").addEventListener("click", function () { $("pick").scrollIntoView({ block: "start" }); $("pick-folder").focus(); });
    $("pick-folder").addEventListener("click", function () { state.pendingApp = null; $("dir-input").click(); });
    $("pick-file").addEventListener("click", function () { state.pendingApp = null; $("file-input").click(); });
    $("dir-input").addEventListener("change", function (e) {
      if (state.sample) state = Object.assign(fresh(), { pendingApp: state.pendingApp });
      var ok = fromFileList(e.target.files);
      e.target.value = "";
      if (ok) run();
    });
    $("file-input").addEventListener("change", function (e) {
      if (state.sample) state = Object.assign(fresh(), { pendingApp: state.pendingApp });
      var files = Array.prototype.slice.call(e.target.files || []);
      e.target.value = "";
      files.reduce(function (p, f) { return p.then(function (acc) { return addSingleFile(f).then(function (ok) { return acc || ok; }); }); }, Promise.resolve(false)).then(function (ok) { if (ok && (state.targets.length || state.result)) run(); });
    });
    $("snap-input").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f) return;
      f.text().then(function (txt) {
        var pj = C.parseJsonText(txt);
        if (!pj.ok || !useSnapshot(pj.value, f.name)) { setStatus(T("ui.snapshotBad"), true); return; }
        if (state.sample) { setStatus(T("ui.snapshotLoaded", { date: state.previousLabel })); return; }
        run();
      });
    });
    var drop = $("drop");
    drop.addEventListener("dragover", function (e) { e.preventDefault(); drop.classList.add("over"); });
    drop.addEventListener("dragleave", function () { drop.classList.remove("over"); });
    drop.addEventListener("drop", function (e) {
      e.preventDefault(); drop.classList.remove("over");
      if (state.sample) state = fresh();
      var items = Array.prototype.slice.call((e.dataTransfer && e.dataTransfer.items) || []);
      var jobs = items.map(function (it) { var en = it.webkitGetAsEntry ? it.webkitGetAsEntry() : null; if (!en) return Promise.resolve(false); if (en.isDirectory) return walkDropped(en); return new Promise(function (res) { en.file(function (f) { res(addSingleFile(f)); }, function () { res(false); }); }); });
      Promise.all(jobs).then(function (oks) { if (oks.some(Boolean)) run(); });
    });
    drop.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("dir-input").click(); } });
    $("deep").addEventListener("change", function () { if (state.result) run(); });
    $("save-snapshot").addEventListener("click", function () { if (state.result) download("ext-gauge-snapshot-" + stamp() + ".json", JSON.stringify(state.result.snapshot, null, 2) + "\n", "application/json"); });
    $("compare").addEventListener("click", function () { $("snap-input").click(); });
    $("save-html").addEventListener("click", function () { if (state.result) download("ext-gauge-report-" + stamp() + ".html", C.renderHtml(C.buildView(state.result.report, lang, { context: "web" })), "text/html"); });
    $("save-json").addEventListener("click", function () { if (state.result) download("ext-gauge-report-" + stamp() + ".json", JSON.stringify(state.result.report, null, 2) + "\n", "application/json"); });
    $("clear").addEventListener("click", function () { state = fresh(); $("results").hidden = true; clear($("report")); setStatus(""); window.scrollTo(0, 0); });
    applyStatic();
  }
  init();
})();
