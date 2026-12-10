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
  /** Copyright and author that this block of metadata names. */
  credits?: Credits;
  /** Facts that a C2PA manifest declares. Only on `c2pa-manifest` findings. */
  c2pa?: C2paFacts;
}

export interface Credits {
  copyright?: string;
  author?: string;
}

export interface C2paFacts {
  apps: string[];
  tools: string[];
  sourceTypes: string[];
  /** The manifest says that a generative AI tool changed pixels. */
  genai: boolean;
  /** Lightroom or Camera Raw Remove tool, with generative AI. */
  removeWithGenai: boolean;
  /** Dates of the actions, ISO 8601. */
  dates: string[];
}

/**
 * - `generative`: the file declares a real generative AI edit or creation.
 * - `label`: a signal that can show an AI label, without a clear generative claim.
 * - `provenance`: provenance data that does not claim AI.
 */
export type CauseLevel = "generative" | "label" | "provenance";

/** A cause of the AI label, in plain words. Findings give the technical detail. */
export interface Cause {
  /** The same id on two files means the same cause. The apps group files by this id. */
  id: string;
  level: CauseLevel;
  /** Short title for a list row. */
  short: string;
  title: string;
  explanation: string;
  /** What to do in the editing software so that the next export has no marker. */
  fix?: string;
  /** Facts from this file, for example the app and the date. */
  evidence: string[];
  /** Indexes in `AuditReport.findings`. */
  findings: number[];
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
  /** Plain name of the block. */
  title?: string;
  /** What the block contains, in plain words. */
  about?: string;
  /** Indexes in `AuditReport.findings` of the findings in this block. */
  findings?: number[];
}

export type Verdict = "clean" | "provenance" | "ai-label" | "generative";

export interface AuditReport {
  format: Format;
  verdict: Verdict;
  findings: Finding[];
  imageDigest: string;
  warnings: string[];
  layout: Block[];
  causes: Cause[];
  /** The copyright and author that the file names. Targeted mode keeps them. */
  credits: Credits;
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
