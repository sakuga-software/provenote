import { ParseError } from "./bytes";
import type { CleanOptions, FormatHandler } from "./formats/handler";
import { heif } from "./formats/heif";
import { jpeg } from "./formats/jpeg";
import { png } from "./formats/png";
import { webp } from "./formats/webp";
import type { AuditReport, CleanMode, CleanResult, Finding, Verdict } from "./types";

export type { Block, BlockRole, AuditReport, CleanMode, CleanResult, Finding, Format, Severity, Verdict, FindingKind } from "./types";
export type { CleanOptions } from "./formats/handler";
export { ParseError } from "./bytes";
export { SOURCE_TYPE_LABELS } from "./sources";

const HANDLERS: FormatHandler[] = [jpeg, png, webp, heif];

export const DEFAULT_OPTIONS: CleanOptions = { removeSoftware: true };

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

export function audit(bytes: Uint8Array): AuditReport {
  const handler = handlerFor(bytes);
  const result = handler.audit(bytes);
  const layout = result.layout.map((block) => {
    const location = block.location;
    const flagged = location !== undefined && result.findings.some((f) => f.location.startsWith(location) && f.removedBy.includes("targeted"));
    return flagged ? { ...block, flagged } : block;
  });
  return { format: handler.format, verdict: verdictOf(result.findings), ...result, layout };
}

function key(f: Finding): string {
  return `${f.kind}|${f.location}|${f.title}`;
}

export function clean(bytes: Uint8Array, mode: CleanMode, options: CleanOptions = DEFAULT_OPTIONS): CleanResult {
  const handler = handlerFor(bytes);
  const before = audit(bytes);
  const cleaned = handler.clean(bytes, mode, options);
  const after = audit(cleaned);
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
