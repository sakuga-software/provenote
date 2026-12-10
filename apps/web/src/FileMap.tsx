import type { Block } from "@provenote/core";
import { formatSize } from "./text";

/** The file map shows each part of the file in file order. Red parts hold data that targeted mode removes. */
export function FileMap({ layout, caption }: { layout: Block[]; caption?: string }) {
  const total = layout.reduce((s, b) => s + b.size, 0) || 1;
  return (
    <figure className="map">
      {caption && <figcaption>{caption}</figcaption>}
      <div className="map-strip mono" role="list">
        {layout.map((b, i) => (
          <div
            key={i}
            role="listitem"
            className={`map-block map-${b.role}${b.flagged ? " map-flagged" : ""}`}
            style={{ flexGrow: Math.max(0.6, Math.log10(b.size + 1) + (b.role === "image" ? 2 + (6 * b.size) / total : 0)) }}
            title={`${b.label} · ${formatSize(b.size)}`}
          >
            <span>{b.label}</span>
            <span className="map-size">{formatSize(b.size)}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}
