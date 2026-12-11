import type { AuditReport, Block, CleanMode } from "@provenote/core";
import { useState } from "react";
import { formatSize, MODE_LABEL } from "./text";

function fate(block: Block, report: AuditReport, mode: CleanMode): string {
  const related = (block.findings ?? []).map((i) => report.findings[i]!);
  const removed = related.filter((f) => f.removedBy.includes(mode)).length;
  if (removed === 0) return "Gardé";
  if (block.label === "EXIF" && mode === "all") return "En partie retiré";
  return removed === related.length ? "Retiré" : "En partie retiré";
}

/** The parts of the file, in file order. A click on a part shows what it contains and what the copy keeps. */
export function FileMap({ report, mode, caption, interactive = true }: { report: AuditReport; mode: CleanMode; caption?: string; interactive?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const layout = report.layout;
  const total = layout.reduce((s, b) => s + b.size, 0) || 1;
  const block = open === null ? null : layout[open]!;
  const causes = block ? report.causes.filter((c) => c.findings.some((i) => block.findings?.includes(i))) : [];
  return (
    <figure className="map">
      {caption && <figcaption>{caption}</figcaption>}
      <div className="map-strip" role="list">
        {layout.map((b, i) => (
          <button
            key={i}
            type="button"
            role="listitem"
            disabled={!interactive}
            aria-pressed={open === i}
            className={`map-block map-${b.role}${b.flagged ? " map-flagged" : ""}${open === i ? " map-open" : ""}`}
            style={{ flexGrow: Math.max(1, Math.log10(b.size + 1) + (b.role === "image" ? 3 + (6 * b.size) / total : 0)) }}
            title={`${b.title ?? b.label} · ${formatSize(b.size)}`}
            onClick={() => setOpen(open === i ? null : i)}
          >
            <span>{b.role === "image" ? "Photo" : b.label}</span>
            <span className="map-size">{formatSize(b.size)}</span>
          </button>
        ))}
      </div>
      {interactive && !block && <p className="small muted">Cliquez sur une partie pour savoir ce qu'elle contient et ce que la copie en garde.</p>}
      {block && (
        <div className="map-detail">
          <p><strong>{block.title ?? block.label}</strong> <span className="muted small">· {formatSize(block.size)}</span></p>
          {block.about && <p>{block.about}</p>}
          {causes.map((c) => <p key={c.id} className="map-cause">{c.title}</p>)}
          <p className="strong">{fate(block, report, mode)} dans la copie (mode « {MODE_LABEL[mode]} »)</p>
        </div>
      )}
      {interactive && <Legend />}
    </figure>
  );
}

function Legend() {
  return (
    <div className="map-legend small muted">
      <span><i className="map-flagged" />Mention retirée</span>
      <span><i className="map-metadata" />Autres infos</span>
      <span><i className="map-structure" />Structure</span>
      <span><i className="map-image" />Photo, jamais modifiée</span>
    </div>
  );
}

const SAMPLE = [
  { label: "EXIF", size: 12_288, role: "metadata" },
  { label: "XMP", size: 9_216, role: "metadata" },
  { label: "C2PA", size: 34_816, role: "metadata", flagged: true },
  { label: "ICC", size: 3_072, role: "metadata" },
  { label: "Photo", size: 4_984_000, role: "image" },
] as const;

/** A fixed example of a Lightroom export. It shows the file map before the visitor drops a photo. */
export function SampleMap() {
  const total = SAMPLE.reduce((s, b) => s + b.size, 0);
  return (
    <figure className="map">
      <div className="map-strip" role="img" aria-label="Exemple : EXIF, XMP, bloc C2PA de 34 Ko avec la mention, profil de couleur, puis la photo de 4,75 Mo, jamais modifiée.">
        {SAMPLE.map((b) => (
          <span
            key={b.label}
            className={`map-block map-${b.role}${"flagged" in b ? " map-flagged" : ""}`}
            style={{ flexGrow: Math.max(1, Math.log10(b.size + 1) + (b.role === "image" ? 3 + (6 * b.size) / total : 0)) }}
          >
            <span>{b.label}</span>
            {("flagged" in b || b.role === "image") && <span className="map-size">{formatSize(b.size)}</span>}
          </span>
        ))}
      </div>
      <Legend />
    </figure>
  );
}
