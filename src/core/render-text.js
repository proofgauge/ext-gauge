// Plain-text report (what the CLI prints).
export function renderText(view) {
  const out = [];
  const line = (s) => out.push(s);
  line(view.title + " · " + view.generated);
  if (view.sampleBanner) line("* " + view.sampleBanner);
  line("");
  line("=== " + view.verdict.label + " ===");
  line(view.verdict.sentence);
  line(view.counts);
  for (const sec of view.sections) {
    line("");
    line("[" + sec.icon + "] " + sec.title + " (" + sec.items.length + ")");
    line("    " + sec.help);
    for (const it of sec.items) {
      line("  " + sec.icon + " " + it.heading + "  — " + it.sub);
      if (sec.bucket === "normal") continue;
      for (const s of it.summary) line("      " + (s.sev === "cap" ? "· " : s.sev === "critical" ? "!! " : s.sev === "high" ? "! " : "  ") + s.text);
      for (const f of it.facts) line("        " + f);
      for (const td of it.todo) line("      → " + td);
      for (const src of it.sources) line("        " + src.url + (src.date ? " (" + src.date + ")" : ""));
    }
  }
  line("");
  if (view.changes.title) {
    line(view.changes.title);
    for (const c of view.changes.lines) line("  [" + c.sevLabel + "] " + c.who + ": " + c.text);
    for (const c of view.changes.quiet) line("  · " + c.who + ": " + c.text);
    if (view.changes.note) line("  " + view.changes.note);
    if (!view.changes.lines.length && !view.changes.quiet.length) line("  " + view.changes.text);
  } else line(view.changes.text);
  line("");
  line(view.targets.title + ":");
  for (const x of view.targets.lines) line("  - " + x.text);
  if (view.targets.note) line("  " + view.targets.note);
  line("");
  line(view.receipt.title + ": " + view.receipt.text);
  line(view.iocs.title + ":");
  for (const x of view.iocs.lines) line("  - " + x);
  line(view.advisoryTable);
  line("");
  line(view.notVisible.title + ":");
  for (const x of view.notVisible.lines) line("  - " + x);
  line("");
  line(view.disclaimer.title + ": " + view.disclaimer.text);
  return out.join("\n") + "\n";
}
