import type { Block, CleanMode, Finding, Format } from "../types";

export interface CleanOptions {
  /** Targeted mode also blanks EXIF Software and xmp:CreatorTool. One report ties the Software tag to an AI label. */
  removeSoftware: boolean;
}

export interface FormatAudit {
  findings: Finding[];
  imageDigest: string;
  warnings: string[];
  layout: Block[];
}

export interface FormatHandler {
  format: Format;
  matches(bytes: Uint8Array): boolean;
  audit(bytes: Uint8Array): FormatAudit;
  clean(bytes: Uint8Array, mode: CleanMode, options: CleanOptions): Uint8Array;
}
