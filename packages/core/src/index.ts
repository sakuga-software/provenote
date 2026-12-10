import { ParseError } from "./bytes";
import type { CleanOptions, FormatHandler } from "./formats/handler";
import { heif } from "./formats/heif";
import { jpeg } from "./formats/jpeg";
import { png } from "./formats/png";
import { webp } from "./formats/webp";
import { describe } from "./blocks";
import { causesOf } from "./causes";
import { mergeCredits } from "./credits";
import type { AuditReport, CleanMode, CleanResult, Finding, Verdict } from "./types";

export type { Block, BlockRole, AuditReport, C2paFacts, Cause, Credits, CauseLevel, CleanMode, CleanResult, Finding, Format, Severity, Verdict, FindingKind } from "./types";
export type { CleanOptions } from "./formats/handler";
export { ParseError } from "./bytes";
export { SOURCE_TYPE_LABELS } from "./sources";

const HANDLERS: FormatHandler[] = [jpeg, png, webp, heif];

export const DEFAULT_OPTIONS: CleanOptions = { removeSoftware: false };

export const WATERMARK_NOTICE =
  "provenote modifie seulement les métadonnées. Les filigranes invisibles inscrits dans les pixels (SynthID, TrustMark, Stable Signature) restent. Une plateforme peut aussi analyser les pixels : le label n'est donc pas garanti de disparaître.";

function handlerFor(bytes: Uint8Array): FormatHandler {
  const handler = HANDLERS.find((h) => h.matches(bytes));
  if (!handler) throw new ParseError("Format non pris en charge (JPEG, PNG, WebP ou HEIC attendu)");
  return handler;
}

export function detectFormat(bytes: Uint8Array) {
  return HANDLERS.find((h) => h.matches(bytes))?.format ?? null;
}

function verdictOf(findings: Finding[]): Verdict {
  if (findings.some((f) => f.generative)) return "generative";
  if (findings.some((f) => f.severity === "ai-label")) return "ai-label";
  if (findings.some((f) => f.severity === "provenance")) return "provenance";
  return "clean";
}

function applyOptions(findings: Finding[], options: CleanOptions): Finding[] {
  return findings.map((f) =>
    f.kind === "software" && !f.generative ? { ...f, removedBy: options.removeSoftware ? ["targeted", "all"] : ["all"] } : f,
  );
}

/** Audits a file. The options change which findings targeted mode removes, so they must match the later `clean` call. */
export function audit(bytes: Uint8Array, options: CleanOptions = DEFAULT_OPTIONS): AuditReport {
  const handler = handlerFor(bytes);
  const raw = handler.audit(bytes);
  const result = { ...raw, findings: applyOptions(raw.findings, options) };
  const layout = result.layout.map((block) => {
    const location = block.location;
    const findings = location === undefined ? [] : result.findings.flatMap((f, i) => (f.location.startsWith(location) ? [i] : []));
    const flagged = findings.some((i) => result.findings[i]!.removedBy.includes("targeted"));
    const [title, about] = describe(block);
    return { ...block, title, about, ...(findings.length ? { findings } : {}), ...(flagged ? { flagged } : {}) };
  });
  return { format: handler.format, verdict: verdictOf(result.findings), ...result, layout, causes: causesOf(result.findings), credits: mergeCredits(result.findings.map((f) => f.credits)) };
}

function key(f: Finding): string {
  return `${f.kind}|${f.location}|${f.title}`;
}

export function clean(bytes: Uint8Array, mode: CleanMode, options: CleanOptions = DEFAULT_OPTIONS): CleanResult {
  const handler = handlerFor(bytes);
  const before = audit(bytes, options);
  const cleaned = handler.clean(bytes, mode, options);
  const after = audit(cleaned, options);
  const afterKeys = new Set(after.findings.map(key));
  return {
    bytes: cleaned,
    mode,
    before,
    after,
    removed: before.findings.filter((f) => !afterKeys.has(key(f))),
    kept: after.findings,
    imageDataIdentical: before.imageDigest === after.imageDigest,
  };
}
