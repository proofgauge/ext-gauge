// One entry point used by both the CLI and the HTML app, so both give the same answer for the same files.
import { scanTargets } from "./scan.js";
import { makeSnapshot, diffSnapshots } from "./snapshot.js";
import { buildReport } from "./report.js";
import { BUILTIN_ADVISORIES, ADVISORY_TABLE_DATE } from "./advisories-data.js";
import { memoryFs } from "./memfs.js";
import { sampleEntries, SAMPLE_TARGETS, SAMPLE_BEFORE_TIME, SAMPLE_NOW } from "./sample.js";

export const TOOL = { name: "ext-gauge", version: "0.1.0" };

/**
 * opts: { fs, targets, deep, extraAdvisories, userAdvisoryFiles, previous (a checked snapshot), iocs, now, sample }
 * Returns { scan, snapshot, report }.
 */
export async function runCheck(opts) {
  const advisories = BUILTIN_ADVISORIES.concat(opts.extraAdvisories || []);
  const now = opts.now || new Date().toISOString();
  const scan = await scanTargets(opts.fs, opts.targets, { deep: !!opts.deep, advisories: advisories, receipt: opts.receipt });
  const snapshot = makeSnapshot(scan, { tool: TOOL, now: now });
  const diff = opts.previous ? diffSnapshots(opts.previous, snapshot) : null;
  const report = buildReport(scan, { advisories: advisories, advisoryDate: ADVISORY_TABLE_DATE, userAdvisoryFiles: opts.userAdvisoryFiles || [], diff: diff, iocs: opts.iocs || null, now: now, tool: TOOL, sample: !!opts.sample });
  return { scan: scan, snapshot: snapshot, report: report };
}

/** The built-in sample: an older snapshot, then today's state compared with it. */
export async function runSample(options) {
  const o = options || {};
  const before = await runCheck({ fs: memoryFs(sampleEntries(false)), targets: SAMPLE_TARGETS, deep: false, now: SAMPLE_BEFORE_TIME, sample: true });
  return runCheck({ fs: memoryFs(sampleEntries(true)), targets: SAMPLE_TARGETS, deep: !!o.deep, previous: before.snapshot, now: o.now || SAMPLE_NOW, sample: true, extraAdvisories: o.extraAdvisories, userAdvisoryFiles: o.userAdvisoryFiles });
}
