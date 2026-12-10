import type { AuditReport, CleanMode, CleanResult, Finding } from "@provenote/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { auditFile, cleanFile } from "./engine";
import { FileMap } from "./FileMap";
import { Alert, Check, Chevron, Download, Info, Lock, Logo, Plus, Upload } from "./icons";
import { EFFECT, EXPLAIN, FORMAT_LABEL, VERDICT, fate, formatSize } from "./text";

interface Item {
  id: number;
  file: File;
  bytes: Uint8Array;
  preview: string;
  report?: AuditReport;
  error?: string;
  selected: boolean;
  acknowledged: boolean;
  expanded: boolean;
  result?: CleanResult;
  output?: { url: string; name: string; decodes: boolean | null };
}

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";
let nextId = 1;

function needsAction(report?: AuditReport): boolean {
  return !!report && report.findings.some((f) => f.removedBy.includes("targeted"));
}

function outputName(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? `${name.slice(0, dot)}-provenote${name.slice(dot)}` : `${name}-provenote`;
}

async function decodes(blob: Blob, format: string): Promise<boolean | null> {
  if (format === "heif") return null;
  try {
    const bitmap = await createImageBitmap(blob);
    bitmap.close();
    return true;
  } catch {
    return false;
  }
}

export function App() {
  const [items, setItems] = useState<Item[]>([]);
  const [mode, setMode] = useState<CleanMode>("targeted");
  const [removeSoftware, setRemoveSoftware] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [view, setView] = useState<"audit" | "cleaned">("audit");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const update = (id: number, patch: Partial<Item>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const removeSoftwareRef = useRef(removeSoftware);

  useEffect(() => {
    if (removeSoftwareRef.current === removeSoftware) return;
    removeSoftwareRef.current = removeSoftware;
    setItems((list) => {
      for (const item of list) {
        auditFile(item.bytes.slice(), removeSoftware).then((report) => update(item.id, { report, selected: needsAction(report) }));
      }
      return list;
    });
  }, [removeSoftware]);

  const addFiles = useCallback(async (files: FileList | File[]) => {
    setView("audit");
    for (const file of Array.from(files)) {
      const id = nextId++;
      const bytes = new Uint8Array(await file.arrayBuffer());
      const item: Item = { id, file, bytes, preview: URL.createObjectURL(file), selected: true, acknowledged: false, expanded: false };
      setItems((list) => [...list, item]);
      auditFile(bytes.slice(), removeSoftwareRef.current)
        .then((report) => update(id, { report, expanded: false, selected: needsAction(report) }))
        .catch((e: Error) => update(id, { error: e.message, selected: false }));
    }
  }, []);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => e.clipboardData?.files.length && addFiles(e.clipboardData.files);
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles]);

  const eligible = (i: Item) => i.report && i.selected && (i.report.verdict !== "generative" || i.acknowledged) && (mode === "all" || needsAction(i.report));
  const toClean = items.filter(eligible);

  const runClean = async () => {
    setBusy(true);
    for (const item of toClean) {
      const result = await cleanFile(item.bytes.slice(), mode, removeSoftware);
      const blob = new Blob([result.bytes as BlobPart], { type: item.file.type || "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      update(item.id, { result, output: { url, name: outputName(item.file.name), decodes: await decodes(blob, result.before.format) } });
    }
    setBusy(false);
    setView("cleaned");
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  };

  const counts = {
    clean: items.filter((i) => i.report?.verdict === "clean").length,
    flagged: items.filter((i) => i.report && i.report.verdict !== "clean").length,
  };

  return (
    <div className="page" onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)} onDrop={onDrop}>
      <header className="top">
        <div className="wrap top-inner">
          <a className="brand" href="./">
            <Logo />
            <span>provenote</span>
          </a>
          <span className="local"><Lock />Analysé sur cet ordinateur, rien n'est envoyé</span>
        </div>
      </header>

      <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => e.target.files && addFiles(e.target.files)} />

      <main className="wrap main">
        {items.length === 0 ? (
          <Empty dragging={dragging} onPick={() => input.current?.click()} />
        ) : view === "audit" ? (
          <>
            <div className="heading-row">
              <div className="stack-6">
                <h1>{items.length} fichier{items.length > 1 ? "s" : ""} analysé{items.length > 1 ? "s" : ""}</h1>
                <p className="muted">{counts.clean} sans trace IA · {counts.flagged} avec des traces</p>
              </div>
              <button type="button" className="btn btn-outline" onClick={() => input.current?.click()}><Plus />Ajouter des fichiers</button>
            </div>

            <section className="panel toolbar" aria-label="Réglages du nettoyage">
              <div className="mode">
                <span id="mode-label" className="strong">Mode</span>
                <div role="radiogroup" aria-labelledby="mode-label" className="segmented">
                  {(["targeted", "all"] as const).map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}>
                      {m === "targeted" ? "Ciblé" : "Tout supprimer"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="toolbar-text">
                <p className="muted">
                  {mode === "targeted"
                    ? "Retire les marqueurs de provenance et d'IA. Garde le profil ICC, l'orientation, le copyright, l'auteur et l'EXIF de l'appareil."
                    : "Retire toutes les métadonnées. Garde le profil ICC et l'orientation."}
                </p>
                {mode === "targeted" && (
                  <label className="check">
                    <input type="checkbox" checked={removeSoftware} onChange={(e) => setRemoveSoftware(e.target.checked)} />
                    Effacer aussi le nom du logiciel d'export (signal possible, non confirmé)
                  </label>
                )}
              </div>
              <button type="button" className="btn btn-primary" disabled={toClean.length === 0 || busy} onClick={runClean}>
                {busy ? "Nettoyage…" : toClean.length === 0 ? "Rien à nettoyer" : `Nettoyer ${toClean.length} copie${toClean.length > 1 ? "s" : ""}`}
              </button>
            </section>

            <ul className="files">
              {items.map((item) => (
                <FileCard key={item.id} item={item} mode={mode} onChange={(patch) => update(item.id, patch)} />
              ))}
            </ul>
            <Notice />
          </>
        ) : (
          <Cleaned items={items.filter((i) => i.result)} onBack={() => setView("audit")} onAdd={() => input.current?.click()} />
        )}
      </main>
      <footer className="wrap foot muted">
        <span>provenote est gratuit et open source (licence MIT).</span>
        <a href="https://github.com/sakuga-software/provenote">Code source</a>
        <span>Existe aussi en app macOS.</span>
      </footer>
    </div>
  );
}

function Empty({ dragging, onPick }: { dragging: boolean; onPick: () => void }) {
  return (
    <div className="empty">
      <div className="stack-12 intro">
        <h1 className="hero">Vos photos sont étiquetées « IA » ? Voyez pourquoi.</h1>
        <p className="lead">
          provenote lit les métadonnées de vos images (Content Credentials C2PA, IPTC, XMP, EXIF), montre ce qui déclenche l'étiquette des réseaux sociaux,
          et peut le retirer d'une copie sans toucher un seul pixel.
        </p>
      </div>
      <button type="button" className={`drop${dragging ? " drop-over" : ""}`} onClick={onPick}>
        <Upload />
        <span className="drop-title">{dragging ? "Déposez pour analyser" : "Déposez vos photos ici"}</span>
        <span className="muted">ou cliquez pour choisir · JPEG, PNG, WebP, HEIC</span>
      </button>
      <ul className="facts">
        <li><strong>100 % local.</strong> Les fichiers ne quittent pas cet ordinateur. Testez en mode avion.</li>
        <li><strong>Sans perte.</strong> Les données image sont recopiées à l'octet près, avec l'empreinte pour preuve.</li>
        <li><strong>Copie, jamais l'original.</strong> Vous téléchargez une copie nettoyée.</li>
      </ul>
      <Notice />
    </div>
  );
}

function Notice() {
  return (
    <p className="notice">
      <strong>Avant de publier.</strong> Le nettoyage ne retire pas les filigranes invisibles inscrits dans les pixels (SynthID, TrustMark). Instagram et d'autres
      peuvent aussi analyser l'image elle-même : la disparition de l'étiquette n'est pas garantie. Si l'image contient une vraie retouche générative, le dire reste
      votre choix et votre responsabilité.
    </p>
  );
}

function Badge({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

function summary(report: AuditReport): string {
  const triggers = report.findings.filter((f) => f.severity === "ai-label").length;
  const removable = report.findings.filter((f) => f.removedBy.includes("targeted")).length;
  if (removable === 0) return `Rien à retirer · ${report.findings.length} élément${report.findings.length > 1 ? "s" : ""} sans effet`;
  return `${report.findings.length} élément${report.findings.length > 1 ? "s" : ""}${triggers ? `, dont ${triggers} qui déclenche${triggers > 1 ? "nt" : ""} l'étiquette` : ""}`;
}

function generativeNote(report: AuditReport): Finding | undefined {
  return report.findings.find((f) => f.generative);
}

function FileCard({ item, mode, onChange }: { item: Item; mode: CleanMode; onChange: (patch: Partial<Item>) => void }) {
  const { report } = item;
  const verdict = report ? VERDICT[report.verdict] : null;
  const generative = report && generativeNote(report);
  const tool = report?.findings.find((f) => f.tool)?.tool;
  return (
    <li className={`panel file${item.expanded ? " file-open" : ""}`}>
      <div className="file-row">
        {report && (mode === "all" || needsAction(report)) ? (
          <input type="checkbox" checked={item.selected} onChange={(e) => onChange({ selected: e.target.checked })} aria-label={`Inclure ${item.file.name} dans le nettoyage`} />
        ) : (
          <span className="check-slot" />
        )}
        <img className="thumb" src={item.preview} alt="" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
        <div className="file-name">
          <span className="mono strong">{item.file.name}</span>
          <span className="small muted">
            {report ? FORMAT_LABEL[report.format] : "…"} · {formatSize(item.file.size)}
            {tool ? ` · ${tool}` : ""}
          </span>
        </div>
        {item.error ? (
          <Badge tone="info">Illisible</Badge>
        ) : verdict ? (
          <Badge tone={verdict.tone}>{verdict.tone === "ok" ? <Check /> : <Alert />}{verdict.label}</Badge>
        ) : (
          <span className="muted small">Analyse…</span>
        )}
        <span className="file-summary small muted">{item.error ?? (report ? summary(report) : "")}</span>
        {report && (
          <button type="button" className="icon-btn" aria-expanded={item.expanded} aria-label={item.expanded ? "Masquer le détail" : `Afficher le détail de ${item.file.name}`} onClick={() => onChange({ expanded: !item.expanded })}>
            <Chevron up={item.expanded} />
          </button>
        )}
      </div>

      {report?.verdict === "generative" && generative && (
        <div className="callout callout-inline">
          {generative.detail.split("\n").filter((line) => line.startsWith("Lightroom :")).map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p>
            <strong>Ce fichier déclare une création ou une retouche par IA générative.</strong>{" "}
            {generative.kind === "ai-generator-text"
              ? "Il contient les paramètres d'un générateur d'images. provenote peut retirer ce bloc, mais l'image reste une création IA. Si vous la publiez, dites-le."
              : "Par exemple une suppression générative (Firefly) : une zone de l'image a été recomposée. Retirer la déclaration ne retire pas la retouche. À vous de juger si elle change le sens de la photo."}
          </p>
          <label className="check">
            <input type="checkbox" checked={item.acknowledged} onChange={(e) => onChange({ acknowledged: e.target.checked })} />
            Je comprends, inclure quand même
          </label>
        </div>
      )}

      {item.expanded && report && (
        <div className="file-detail">
          <FileMap layout={report.layout} caption="Carte du fichier" />
          {report.warnings.map((w) => (
            <p key={w} className="callout"><Info />{w}</p>
          ))}
          <Findings findings={report.findings} mode={mode} />
        </div>
      )}
    </li>
  );
}

function Findings({ findings, mode }: { findings: Finding[]; mode: CleanMode }) {
  if (findings.length === 0) return <p className="muted">Aucune métadonnée trouvée.</p>;
  return (
    <div className="table-box">
      <table className="t">
        <thead>
          <tr>
            <th scope="col">Élément</th>
            <th scope="col">Emplacement</th>
            <th scope="col">Écrit par</th>
            <th scope="col">Effet</th>
            <th scope="col">En mode {mode === "targeted" ? "Ciblé" : "Tout supprimer"}</th>
          </tr>
        </thead>
        <tbody>
          {findings.map((f, i) => (
            <tr key={i}>
              <th scope="row">
                <div className="stack-4">
                  <span className="strong">{f.title}</span>
                  {f.detail && <span className="mono small detail">{f.detail}</span>}
                  <span className="muted">{EXPLAIN[f.kind]}</span>
                </div>
              </th>
              <td className="mono small">{f.location}</td>
              <td>{f.tool ?? "—"}</td>
              <td><Badge tone={EFFECT[f.severity].tone}>{EFFECT[f.severity].label}</Badge></td>
              <td className={f.removedBy.includes(mode) ? "strong" : "muted"}>{fate(f, mode)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cleaned({ items, onBack, onAdd }: { items: Item[]; onBack: () => void; onAdd: () => void }) {
  const allIdentical = items.every((i) => i.result?.imageDataIdentical);
  return (
    <>
      <div className="heading-row">
        <div className="stack-6">
          <h1>{items.length} copie{items.length > 1 ? "s" : ""} prête{items.length > 1 ? "s" : ""}</h1>
          <p className="muted">Les originaux n'ont pas changé.</p>
        </div>
        <div className="row-8">
          <button type="button" className="btn btn-outline" onClick={onBack}>Retour à l'audit</button>
          <button type="button" className="btn btn-outline" onClick={onAdd}><Plus />Autres fichiers</button>
        </div>
      </div>
      {allIdentical && (
        <p className="proof"><Check /><span><strong>Pixels identiques.</strong> Les données image de chaque copie ont la même empreinte SHA-256 que l'original.</span></p>
      )}
      <ul className="files">
        {items.map((item) => {
          const r = item.result!;
          return (
            <li key={item.id} className="panel file-result">
              <div className="file-row">
                <img className="thumb" src={item.output!.url} alt="" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
                <div className="file-name">
                  <span className="mono strong">{item.output!.name}</span>
                  <span className="small muted">{formatSize(item.file.size)} → {formatSize(r.bytes.length)}</span>
                </div>
                <Badge tone={VERDICT[r.after.verdict].tone}>{VERDICT[r.after.verdict].tone === "ok" ? <Check /> : <Alert />}{VERDICT[r.after.verdict].label}</Badge>
                <a className="btn btn-primary" href={item.output!.url} download={item.output!.name}><Download />Télécharger</a>
              </div>
              <div className="file-detail">
                <div className="maps">
                  <FileMap layout={r.before.layout} caption="Avant" />
                  <FileMap layout={r.after.layout} caption="Après" />
                </div>
                <dl className="hashes mono small">
                  <dt>Empreinte des données image, avant</dt><dd>{r.before.imageDigest}</dd>
                  <dt>Après</dt><dd>{r.after.imageDigest} {r.imageDataIdentical ? "✓ identique" : "≠ différente"}</dd>
                  {item.output!.decodes !== null && (<><dt>Décodage</dt><dd>{item.output!.decodes ? "le navigateur affiche la copie" : "le navigateur ne décode pas la copie"}</dd></>)}
                </dl>
                <div className="lists">
                  <section>
                    <h2>Retiré ({r.removed.length})</h2>
                    <ul>{r.removed.map((f, i) => <li key={i}><span className="strong">{f.title}</span> <span className="mono small muted">{f.location}</span></li>)}</ul>
                  </section>
                  <section>
                    <h2>Gardé ({r.kept.length})</h2>
                    <ul>{r.kept.length ? r.kept.map((f, i) => <li key={i}><span className="strong">{f.title}</span> <span className="mono small muted">{f.location}</span></li>) : <li className="muted">Rien d'autre que les données image et le profil couleur.</li>}</ul>
                  </section>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <Notice />
    </>
  );
}
