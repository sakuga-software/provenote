import type { AuditReport, Block, CleanMode } from "@provenote/core";
import { useState } from "react";
import { formatSize, MODE_LABEL, nb } from "./text";

function fate(block: Block, report: AuditReport, mode: CleanMode): string {
  const related = (block.findings ?? []).map((i) => report.findings[i]!);
  const removed = related.filter((f) => f.removedBy.includes(mode)).length;
  if (removed === 0) return "Gardé";
  if (block.label === "EXIF" && mode === "all") return "En partie retiré";
  return removed === related.length ? "Retiré" : "En partie retiré";
}

const grow = (b: Block, total: number) => Math.max(1, Math.log10(b.size + 1) + (b.role === "image" ? 3 + (6 * b.size) / total : 0));

/** The parts of the file, in file order. A click on a part shows what it contains and what the copy keeps. */
export function FileMap({ report, mode, caption, interactive = true }: { report: AuditReport; mode: CleanMode; caption: string; interactive?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const layout = report.layout;
  const total = layout.reduce((s, b) => s + b.size, 0) || 1;
  const block = open === null ? null : layout[open]!;
  const causes = block ? report.causes.filter((c) => c.findings.some((i) => block.findings?.includes(i))) : [];
  return (
    <figure className="map">
      <figcaption>{caption}</figcaption>
      <div className="map-strip" role={interactive ? "group" : "list"} aria-label={caption}>
        {layout.map((b, i) =>
          interactive ? (
            <button
              key={i}
              type="button"
              aria-pressed={open === i}
              className={`map-block map-${b.role}${b.flagged ? " map-flagged" : ""}`}
              style={{ flexGrow: grow(b, total) }}
              title={`${b.title ?? b.label} · ${formatSize(b.size)}`}
              onClick={() => setOpen(open === i ? null : i)}
            >
              <span>{b.role === "image" ? "Image" : b.label}</span>
              <span className="map-size">{formatSize(b.size)}</span>
            </button>
          ) : (
            <span key={i} role="listitem" className={`map-block map-${b.role}${b.flagged ? " map-flagged" : ""}`} style={{ flexGrow: grow(b, total) }}>
              <span>{b.role === "image" ? "Image" : b.label}</span>
              <span className="map-size">{formatSize(b.size)}</span>
            </span>
          ),
        )}
      </div>
      {interactive && !block && <p className="small muted">{nb("Choisissez une partie pour savoir ce qu'elle contient et ce que la copie en garde.")}</p>}
      {block && (
        <div className="map-detail" aria-live="polite">
          <p>
            <strong>{block.title ?? block.label}</strong> <span className="muted">· {formatSize(block.size)}</span>
          </p>
          {block.about && <p>{nb(block.about)}</p>}
          {causes.map((c) => (
            <p key={c.id} className="tone-danger">{nb(c.title)}</p>
          ))}
          <p className="strong">{nb(`${fate(block, report, mode)} dans la copie (mode « ${MODE_LABEL[mode]} »)`)}</p>
        </div>
      )}
      {interactive && (
        <div className="map-legend small muted">
          <span><i className="map-flagged" />Mention retirée</span>
          <span><i className="map-metadata" />Autres métadonnées</span>
          <span><i className="map-structure" />Structure</span>
          <span><i className="map-image" />Image, jamais modifiée</span>
        </div>
      )}
    </figure>
  );
}
