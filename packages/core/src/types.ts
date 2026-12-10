export type Format = "jpeg" | "png" | "webp" | "heif";

export type CleanMode = "targeted" | "all";

/**
 * - `ai-label`: a signal that platforms such as Instagram read to show an AI label.
 * - `provenance`: provenance data without a generative AI claim.
 * - `info`: ordinary metadata.
 */
export type Severity = "ai-label" | "provenance" | "info";

export type FindingKind =
  | "c2pa-manifest"
  | "iptc-digital-source-type"
  | "iptc-ai-fields"
  | "xmp-provenance-pointer"
  | "xmp-edit-history"
  | "xmp-develop-settings"
  | "xmp-credit"
  | "software"
  | "ai-generator-text"
  | "exif"
  | "xmp"
  | "iptc-iim"
  | "comment"
  | "other-metadata";

export interface Finding {
  kind: FindingKind;
  severity: Severity;
  /** The finding claims generative AI content, for example `trainedAlgorithmicMedia`. */
  generative: boolean;
  /** Where the data is in the file, for example `APP11 (JUMBF)` or `chunk caBX`. */
  location: string;
  title: string;
  detail: string;
  /** The tool that wrote the data, if the data names it. */
  tool?: string;
  removedBy: CleanMode[];
}

export type BlockRole = "structure" | "metadata" | "image";

/** One part of the file, in file order, for the file map. */
export interface Block {
  label: string;
  size: number;
  role: BlockRole;
  /** Findings whose `location` starts with this prefix belong to the block. */
  location?: string;
  /** Targeted mode changes or removes data in this block. */
  flagged?: boolean;
}

export type Verdict = "clean" | "provenance" | "ai-label" | "generative";

export interface AuditReport {
  format: Format;
  verdict: Verdict;
  findings: Finding[];
  imageDigest: string;
  warnings: string[];
  layout: Block[];
}

export interface CleanResult {
  bytes: Uint8Array;
  mode: CleanMode;
  removed: Finding[];
  kept: Finding[];
  before: AuditReport;
  after: AuditReport;
  /** True if the image data digest is the same before and after. */
  imageDataIdentical: boolean;
}
