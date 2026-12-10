import type { AuditReport, Cause, CleanMode, CleanResult, Finding } from "@provenote/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { auditFile, cleanFile } from "./engine";
import { FileMap } from "./FileMap";
import { Alert, Check, Chevron, Download, Info, Lock, Logo, Plus, Upload } from "./icons";
import { EFFECT, EXPLAIN, FORMAT_LABEL, LEVEL, MODE_LABEL, VERDICT, fate, formatSize } from "./text";
import { zip } from "./zip";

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
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(0);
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
    const list = Array.from(files);
    setLoading((n) => n + list.length);
    for (const file of list) {
      const id = nextId++;
      const bytes = new Uint8Array(await file.arrayBuffer());
      const item: Item = { id, file, bytes, preview: URL.createObjectURL(file), selected: true, acknowledged: false, expanded: false };
      setItems((current) => [...current, item]);
      setLoading((n) => n - 1);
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

  const wants = (i: Item) => !!i.report && !i.result && i.selected && (mode === "all" || needsAction(i.report));
  const wanted = items.filter(wants);
  const needsAck = wanted.filter((i) => i.report!.verdict === "generative" && !i.acknowledged);
  const ready = wanted.filter((i) => !needsAck.includes(i));

  const requestClean = () => (needsAck.length ? setConfirming(true) : runClean(wanted));

  const runClean = async (targets: Item[]) => {
    setConfirming(false);
    setBusy(true);
    for (const item of targets) {
      const result = await cleanFile(item.bytes.slice(), mode, removeSoftware);
      const blob = new Blob([result.bytes as BlobPart], { type: item.file.type || "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      update(item.id, { result, output: { url, name: item.file.name, decodes: await decodes(blob, result.before.format) } });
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
                <h1>{items.length} photo{items.length > 1 ? "s" : ""} analysée{items.length > 1 ? "s" : ""}</h1>
                <p className="muted">{counts.flagged} avec une mention à retirer · {counts.clean} sans mention d'IA</p>
              </div>
              <button type="button" className="btn btn-outline" onClick={() => input.current?.click()}><Plus />Ajouter des photos</button>
            </div>

            <section className="panel toolbar" aria-label="Réglages du nettoyage">
              <div className="mode">
                <span id="mode-label" className="strong">Mode</span>
                <div role="radiogroup" aria-labelledby="mode-label" className="segmented">
                  {(["targeted", "all"] as const).map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}>
                      {MODE_LABEL[m]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="toolbar-text">
                <p className="muted">
                  {mode === "targeted"
                    ? "Retire seulement les mentions d'IA et l'historique de retouche. Garde le copyright, l'appareil et les couleurs."
                    : "Retire toutes les infos du fichier. Garde les couleurs et l'orientation."}
                </p>
                {mode === "targeted" && (
                  <label className="check">
                    <input type="checkbox" checked={removeSoftware} onChange={(e) => setRemoveSoftware(e.target.checked)} />
                    Effacer aussi le nom du logiciel d'export (signal possible, non confirmé)
                  </label>
                )}
              </div>
              <button type="button" className="btn btn-primary" disabled={wanted.length === 0 || busy || loading > 0 || items.some((i) => !i.report && !i.error)} onClick={requestClean}>
                {busy ? "Nettoyage…" : wanted.length === 0 ? "Rien à nettoyer" : `Nettoyer ${wanted.length} photo${wanted.length > 1 ? "s" : ""}`}
              </button>
            </section>

            {confirming && (
              <section className="panel confirm" role="alertdialog" aria-labelledby="confirm-title">
                <h2 id="confirm-title">{needsAck.length} photo{needsAck.length > 1 ? "s déclarent" : " déclare"} une retouche par IA générative</h2>
                <p>
                  Ces photos contiennent une vraie retouche faite par IA. provenote retire la mention, pas la retouche. Pour un fichier sans mention, vous pouvez
                  aussi refaire la retouche sans IA et réexporter.
                </p>
                <div className="row-8">
                  <button type="button" className="btn btn-primary" onClick={() => { setItems((l) => l.map((i) => ({ ...i, acknowledged: true }))); runClean(wanted); }}>
                    Tout accepter et nettoyer {wanted.length} photo{wanted.length > 1 ? "s" : ""}
                  </button>
                  {ready.length > 0 && (
                    <button type="button" className="btn btn-outline" onClick={() => runClean(ready)}>Nettoyer seulement les {ready.length} autre{ready.length > 1 ? "s" : ""}</button>
                  )}
                  <button type="button" className="btn btn-outline" onClick={() => setConfirming(false)}>Annuler</button>
                </div>
              </section>
            )}

            <Causes items={items} />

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
          provenote lit les informations cachées dans vos fichiers, vous dit en clair pourquoi Instagram peut les étiqueter « Info IA », et écrit une copie
          sans cette mention, sans toucher un seul pixel.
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

function Causes({ items }: { items: Item[] }) {
  const groups = new Map<string, { cause: Cause; items: Item[] }>();
  for (const item of items) for (const cause of item.report?.causes ?? []) {
    const group = groups.get(cause.id) ?? { cause, items: [] };
    group.items.push(item);
    groups.set(cause.id, group);
  }
  const order = { generative: 0, label: 1, provenance: 2 } as const;
  const sorted = [...groups.values()].sort((a, b) => order[a.cause.level] - order[b.cause.level] || b.items.length - a.items.length);
  const clean = items.filter((i) => i.report && i.report.causes.length === 0);
  if (!sorted.length && !clean.length) return null;
  return (
    <section className="causes" aria-label="Pourquoi Instagram peut les étiqueter">
      {sorted.length > 0 && <h2>Pourquoi Instagram peut les étiqueter</h2>}
      {sorted.map(({ cause, items: group }) => (
        <article key={cause.id} className={`panel cause cause-${LEVEL[cause.level].tone}`}>
          <h3>{cause.title}</h3>
          <p className={`small strong tone-${LEVEL[cause.level].tone}`}>{group.length} photo{group.length > 1 ? "s" : ""} · {LEVEL[cause.level].label}</p>
          <div className="strip">{group.map((i) => <img key={i.id} src={i.preview} alt={i.file.name} title={i.file.name} />)}</div>
          <p>{cause.explanation}</p>
          {cause.fix && <p className="fix"><strong>La vraie solution :</strong> {cause.fix}</p>}
          {cause.evidence.length > 0 && <p className="chips">{cause.evidence.map((e) => <span key={e}>{e}</span>)}</p>}
        </article>
      ))}
      {clean.length > 0 && (
        <article className="panel cause cause-ok">
          <h3>{clean.length} photo{clean.length > 1 ? "s" : ""} sans mention d'IA</h3>
          <div className="strip">{clean.map((i) => <img key={i.id} src={i.preview} alt={i.file.name} title={i.file.name} />)}</div>
          <p className="muted">Rien à retirer pour l'étiquette. Si Instagram les étiquette quand même, la cause n'est pas dans le fichier : la plateforme a pu analyser l'image elle-même.</p>
        </article>
      )}
    </section>
  );
}

function FileCard({ item, mode, onChange }: { item: Item; mode: CleanMode; onChange: (patch: Partial<Item>) => void }) {
  const { report } = item;
  const verdict = report ? VERDICT[report.verdict] : null;
  const cause = report?.causes[0];
  const credit = report && (report.credits.copyright ?? report.credits.author);
  return (
    <li className={`panel file${item.expanded ? " file-open" : ""}`}>
      <div className="file-row">
        {report && !item.result && (mode === "all" || needsAction(report)) ? (
          <input type="checkbox" checked={item.selected} onChange={(e) => onChange({ selected: e.target.checked })} aria-label={`Inclure ${item.file.name} dans le nettoyage`} />
        ) : (
          <span className="check-slot" />
        )}
        <img className="thumb" src={item.preview} alt="" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
        <div className="file-name">
          <span className="mono strong">{item.file.name}</span>
          <span className="small muted">{report ? FORMAT_LABEL[report.format] : "…"} · {formatSize(item.file.size)}</span>
        </div>
        {item.error ? (
          <Badge tone="info">Illisible</Badge>
        ) : item.result ? (
          <Badge tone="ok"><Check />Copie prête</Badge>
        ) : verdict ? (
          <Badge tone={verdict.tone}>{verdict.tone === "ok" ? <Check /> : <Alert />}{verdict.label}</Badge>
        ) : (
          <span className="muted small">Analyse…</span>
        )}
        <span className="file-summary small">{item.error ?? (cause ? cause.short : report ? "Rien à retirer" : "")}</span>
        {report && (
          <button type="button" className="icon-btn" aria-expanded={item.expanded} aria-label={item.expanded ? "Masquer le détail" : `Afficher le détail de ${item.file.name}`} onClick={() => onChange({ expanded: !item.expanded })}>
            <Chevron up={item.expanded} />
          </button>
        )}
      </div>

      {item.expanded && report && (
        <div className="file-detail">
          {report.causes.map((c) => (
            <div key={c.id} className={`callout callout-inline cause-${LEVEL[c.level].tone}`}>
              <p><strong>{c.title}</strong></p>
              <p>{c.explanation}</p>
              {c.fix && <p><strong>La vraie solution :</strong> {c.fix}</p>}
            </div>
          ))}
          {report.verdict === "generative" && !item.result && (
            <label className="check">
              <input type="checkbox" checked={item.acknowledged} onChange={(e) => onChange({ acknowledged: e.target.checked })} />
              Retirer la mention quand même pour cette photo
            </label>
          )}
          <p className="small muted">
            {credit ? <>Copyright gardé : <strong>{credit}</strong></> : "Aucun copyright dans ce fichier. Vous pouvez l'ajouter dans Lightroom, panneau Métadonnées, avant l'export."}
          </p>
          <FileMap report={report} mode={mode} caption="Ce que contient le fichier" />
          {report.warnings.map((w) => (
            <p key={w} className="callout"><Info />{w}</p>
          ))}
          <details>
            <summary>Détails techniques</summary>
            <Findings findings={report.findings} mode={mode} />
          </details>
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
            <th scope="col">En mode « {MODE_LABEL[mode]} »</th>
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

async function saveToFolder(items: Item[]): Promise<number> {
  const picker = (window as unknown as { showDirectoryPicker?: (o: object) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
  if (!picker) return 0;
  const folder = await picker({ mode: "readwrite", id: "provenote-export" });
  for (const item of items) {
    const handle = await folder.getFileHandle(item.file.name, { create: true });
    const writable = await (handle as unknown as { createWritable: () => Promise<{ write: (d: BlobPart) => Promise<void>; close: () => Promise<void> }> }).createWritable();
    await writable.write(item.result!.bytes as BlobPart);
    await writable.close();
  }
  return items.length;
}

function Cleaned({ items, onBack, onAdd }: { items: Item[]; onBack: () => void; onAdd: () => void }) {
  const allIdentical = items.every((i) => i.result?.imageDataIdentical);
  const [saved, setSaved] = useState<string | null>(null);
  const canPickFolder = typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === "function";
  const downloadZip = () => {
    const url = URL.createObjectURL(zip(items.map((i) => ({ name: i.file.name, bytes: i.result!.bytes }))));
    const a = document.createElement("a");
    a.href = url;
    a.download = "provenote.zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  return (
    <>
      <div className="heading-row">
        <div className="stack-6">
          <h1>{items.length} copie{items.length > 1 ? "s" : ""} prête{items.length > 1 ? "s" : ""}</h1>
          <p className="muted">Les originaux n'ont pas changé. Les copies gardent le nom d'origine.</p>
        </div>
        <div className="row-8">
          <button type="button" className="btn btn-outline" onClick={onBack}>Retour</button>
          <button type="button" className="btn btn-outline" onClick={onAdd}><Plus />Autres photos</button>
        </div>
      </div>
      <section className="panel save-all">
        <button type="button" className="btn btn-primary" onClick={downloadZip}><Download />Tout télécharger (.zip)</button>
        {canPickFolder && (
          <button type="button" className="btn btn-outline" onClick={() => saveToFolder(items).then((n) => n && setSaved(`${n} copie${n > 1 ? "s" : ""} enregistrée${n > 1 ? "s" : ""} dans le dossier choisi.`)).catch(() => {})}>
            Enregistrer dans un dossier…
          </button>
        )}
        {saved && <span className="small strong tone-ok">{saved}</span>}
      </section>
      {allIdentical && (
        <p className="proof"><Check /><span><strong>Vos photos sont identiques à l'octet près</strong> : aucune perte de qualité. Seules les infos cachées ont changé.</span></p>
      )}
      <ul className="files">
        {items.map((item) => {
          const r = item.result!;
          return (
            <li key={item.id} className="panel file-result">
              <div className="file-row">
                <img className="thumb" src={item.output!.url} alt="" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
                <div className="file-name">
                  <span className="mono strong">{item.file.name}</span>
                  <span className="small muted">{formatSize(item.file.size)} → {formatSize(r.bytes.length)} · {r.removed.length} élément{r.removed.length > 1 ? "s" : ""} retiré{r.removed.length > 1 ? "s" : ""}</span>
                </div>
                <Badge tone={VERDICT[r.after.verdict].tone}>{VERDICT[r.after.verdict].tone === "ok" ? <Check /> : <Alert />}{VERDICT[r.after.verdict].label}</Badge>
                <a className="btn btn-outline" href={item.output!.url} download={item.file.name}><Download />Télécharger</a>
              </div>
              <details className="file-detail">
                <summary>Preuve et détails</summary>
                <div className="maps">
                  <FileMap report={r.before} mode={r.mode} caption="Avant" interactive={false} />
                  <FileMap report={r.after} mode={r.mode} caption="Après" interactive={false} />
                </div>
                <dl className="hashes mono small">
                  <dt>Empreinte SHA-256 des pixels, avant</dt><dd>{r.before.imageDigest}</dd>
                  <dt>Après</dt><dd>{r.after.imageDigest} {r.imageDataIdentical ? "✓ identique" : "≠ différente"}</dd>
                  {item.output!.decodes !== null && (<><dt>Affichage</dt><dd>{item.output!.decodes ? "le navigateur affiche bien la copie" : "le navigateur n'affiche pas la copie"}</dd></>)}
                </dl>
                <div className="lists">
                  <section>
                    <h2>Retiré ({r.removed.length})</h2>
                    <ul>{r.removed.map((f, i) => <li key={i}><span className="strong">{f.title}</span> <span className="mono small muted">{f.location}</span></li>)}</ul>
                  </section>
                  <section>
                    <h2>Gardé ({r.kept.length})</h2>
                    <ul>{r.kept.length ? r.kept.map((f, i) => <li key={i}><span className="strong">{f.title}</span> <span className="mono small muted">{f.location}</span></li>) : <li className="muted">Rien d'autre que la photo et son profil de couleur.</li>}</ul>
                  </section>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
      <Notice />
    </>
  );
}
