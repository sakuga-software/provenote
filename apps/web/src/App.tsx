import type { AuditReport, Cause, CleanMode, CleanResult, Finding } from "@provenote/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { auditFile, cleanFile } from "./engine";
import { FileMap, SampleMap } from "./FileMap";
import { Check, Disclosure, Download, Info, Lock, Logo, Plus } from "./icons";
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

type Tone = "danger" | "warn" | "ok" | "info";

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

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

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
  const cleaned = items.filter((i) => i.result);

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
  const step = items.length === 0 ? 0 : view === "cleaned" ? 3 : busy || confirming ? 2 : 1;
  const analysing = loading > 0 || items.some((i) => !i.report && !i.error);
  const cleanLabel = busy ? "Nettoyage…" : analysing ? "Analyse…" : wanted.length === 0 ? "Rien à nettoyer" : `Nettoyer ${plural(wanted.length, "photo", "photos")}`;

  return (
    <div className="page" onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)} onDrop={onDrop}>
      <header className="top">
        <a className="brand" href="./">
          <Logo />
          <span>provenote</span>
        </a>
        <Steps step={step} canVerify={cleaned.length > 0} onAudit={() => setView("audit")} onVerify={() => setView("cleaned")} />
        <span className="local"><Lock />Rien ne quitte cet ordinateur</span>
      </header>

      <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => e.target.files && addFiles(e.target.files)} />

      <main className="main">
        {items.length === 0 ? (
          <Empty dragging={dragging} onPick={() => input.current?.click()} />
        ) : view === "audit" ? (
          <>
            <div className="title-row">
              <h1>{plural(items.length, "photo analysée", "photos analysées")}</h1>
              <p className="muted">{counts.flagged} avec une mention à retirer · {counts.clean} sans mention d'IA</p>
            </div>
            <div className="workspace">
              <div className="content">

                {confirming && (
                  <Confirm
                    count={needsAck.length}
                    wanted={wanted.length}
                    ready={ready.length}
                    onAll={() => { setItems((l) => l.map((i) => ({ ...i, acknowledged: true }))); runClean(wanted); }}
                    onReady={() => runClean(ready)}
                    onCancel={() => setConfirming(false)}
                  />
                )}

                <Causes items={items} />

                <Panel id="files" title="Photos" count={items.length}>
                  <ul className="files">
                    {items.map((item) => (
                      <FileRow key={item.id} item={item} mode={mode} onChange={(patch) => update(item.id, patch)} />
                    ))}
                  </ul>
                </Panel>
                <Notice />
              </div>

              <aside className="side" aria-label="Réglages du nettoyage">
                <section className="pnl">
                  <header className="pnl-head"><h2>Nettoyage</h2></header>
                  <div className="pnl-body side-body">
                    <div className="field">
                      <span id="mode-label" className="field-label">Mode</span>
                      <div role="radiogroup" aria-labelledby="mode-label" className="segmented">
                        {(["targeted", "all"] as const).map((m) => (
                          <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}>
                            {MODE_LABEL[m]}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="side-text">
                      {mode === "targeted"
                        ? "Retire seulement les mentions d'IA et l'historique de retouche. Garde le copyright, l'appareil et les couleurs."
                        : "Retire toutes les infos du fichier. Garde les couleurs et l'orientation."}
                    </p>
                    {mode === "targeted" && (
                      <label className="check">
                        <input type="checkbox" checked={removeSoftware} onChange={(e) => setRemoveSoftware(e.target.checked)} />
                        <span>Effacer aussi le nom du logiciel d'export <span className="muted">(signal possible, non confirmé)</span></span>
                      </label>
                    )}
                    <button type="button" className="btn btn-primary btn-wide" disabled={wanted.length === 0 || busy || analysing} onClick={requestClean}>
                      {cleanLabel}
                    </button>
                    <button type="button" className="btn btn-quiet btn-wide" onClick={() => input.current?.click()}><Plus />Ajouter des photos</button>
                  </div>
                </section>
              </aside>
            </div>
            <div className="mobile-bar">
              <button type="button" className="btn btn-primary btn-wide" disabled={wanted.length === 0 || busy || analysing} onClick={requestClean}>
                {cleanLabel}
              </button>
            </div>
          </>
        ) : (
          <Cleaned items={cleaned} onBack={() => setView("audit")} onAdd={() => input.current?.click()} />
        )}
      </main>
      <footer className="foot">
        <span>provenote est gratuit et open source (licence MIT).</span>
        <a href="https://github.com/sakuga-software/provenote">Code source</a>
        <span>Existe aussi en app macOS.</span>
        <nav className="foot-legal" aria-label="Informations légales">
          <a href="/mentions-legales">Mentions légales</a>
          <a href="/confidentialite">Confidentialité</a>
          <a href="/conditions">Conditions d'utilisation</a>
          <a href="/licences">Licences et crédits</a>
        </nav>
      </footer>
    </div>
  );
}

const STEPS = ["Comprendre", "Nettoyer", "Vérifier"] as const;

function Steps({ step, canVerify, onAudit, onVerify }: { step: number; canVerify: boolean; onAudit: () => void; onVerify: () => void }) {
  return (
    <nav className="steps" aria-label="Étapes">
      <ol>
        {STEPS.map((label, i) => {
          const n = i + 1;
          const current = step === n;
          const action = n === 1 && step === 3 ? onAudit : n === 3 && canVerify && step !== 3 ? onVerify : null;
          return (
            <li key={label} aria-current={current ? "step" : undefined} className={current ? "step-current" : undefined}>
              {action ? <button type="button" onClick={action}>{label}</button> : <span>{label}</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Confirm({ count, wanted, ready, onAll, onReady, onCancel }: { count: number; wanted: number; ready: number; onAll: () => void; onReady: () => void; onCancel: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <section className="pnl confirm" role="alertdialog" aria-labelledby="confirm-title" aria-describedby="confirm-text">
      <div className="pnl-body stack">
        <h2 id="confirm-title" ref={title} tabIndex={-1}>
          <i className="swatch swatch-danger" aria-hidden="true" />
          {count} photo{count > 1 ? "s déclarent" : " déclare"} une retouche par IA générative
        </h2>
        <p id="confirm-text" className="prose">
          Ces photos contiennent une vraie retouche faite par IA. provenote retire la mention, pas la retouche. Pour un fichier sans mention, vous pouvez
          aussi refaire la retouche sans IA et réexporter.
        </p>
        <div className="row">
          <button type="button" className="btn btn-primary" onClick={onAll}>Tout accepter et nettoyer {plural(wanted, "photo", "photos")}</button>
          {ready > 0 && <button type="button" className="btn btn-quiet" onClick={onReady}>Nettoyer seulement les {ready} autre{ready > 1 ? "s" : ""}</button>}
          <button type="button" className="btn btn-quiet" onClick={onCancel}>Annuler</button>
        </div>
      </div>
    </section>
  );
}

function Empty({ dragging, onPick }: { dragging: boolean; onPick: () => void }) {
  return (
    <div className="empty">
      <div className="empty-main">
        <h1 className="hero">Vos photos sont étiquetées « IA » ? Voyez pourquoi.</h1>
        <p className="lead">
          provenote lit les informations cachées dans vos fichiers, vous dit en clair pourquoi Instagram peut les étiqueter « Info IA », et écrit une copie
          sans cette mention, sans toucher un seul pixel.
        </p>
        <button type="button" className={`well${dragging ? " well-over" : ""}`} onClick={onPick}>
          <span className="well-title">{dragging ? "Déposez pour analyser" : "Déposez vos photos ici"}</span>
          <span className="btn btn-primary" aria-hidden="true">Choisir des photos</span>
          <span className="well-hint">JPEG, PNG, WebP, HEIC</span>
        </button>
      </div>

      <section className="pnl sample" aria-labelledby="sample-title">
        <header className="pnl-head">
          <h2 id="sample-title">Ce que provenote lit</h2>
          <span className="pnl-count">Exemple</span>
        </header>
        <div className="pnl-body stack">
          <p className="sample-file">
            <span>export-lightroom.jpg</span>
            <span className="muted">4,81 Mo</span>
          </p>
          <SampleMap />
          <p className="side-text">
            L'outil Supprimer de Lightroom a écrit « modifié avec de l'IA générative » dans les Content Credentials. C'est ce bloc qu'Instagram lit.
          </p>
          <dl className="meta">
            <dt>Traitement</dt><dd>Dans ce navigateur. Testez en mode avion.</dd>
            <dt>Pixels</dt><dd>Recopiés à l'octet près, avec l'empreinte pour preuve.</dd>
            <dt>Originaux</dt><dd>Jamais modifiés. Vous téléchargez une copie.</dd>
          </dl>
        </div>
      </section>

      <Notice />
    </div>
  );
}

function Notice() {
  return (
    <p className="notice">
      <Info />
      <span>
        <strong>Avant de publier.</strong> Le nettoyage ne retire pas les filigranes invisibles inscrits dans les pixels (SynthID, TrustMark). Instagram et
        d'autres peuvent aussi analyser l'image elle-même : la disparition de l'étiquette n'est pas garantie. Si l'image contient une vraie retouche
        générative, le dire reste votre choix et votre responsabilité.
      </span>
    </p>
  );
}

function Panel({ id, title, count, children }: { id: string; title: string; count: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="pnl" aria-labelledby={`${id}-title`}>
      <header className="pnl-head">
        <h2 id={`${id}-title`}>
          <button type="button" className="pnl-toggle" aria-expanded={open} aria-controls={`${id}-body`} onClick={() => setOpen(!open)}>
            <Disclosure open={open} />
            {title}
          </button>
        </h2>
        <span className="pnl-count">{count}</span>
      </header>
      <div id={`${id}-body`} hidden={!open}>{children}</div>
    </section>
  );
}

function Label({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className={`label label-${tone}`}>
      <i className={`swatch swatch-${tone}`} aria-hidden="true" />
      {children}
    </span>
  );
}

function Cell({ src, name, tone }: { src: string; name: string; tone?: Tone }) {
  return (
    <span className={`cell${tone ? ` cell-${tone}` : ""}`} title={name}>
      <img src={src} alt={name} onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
    </span>
  );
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
    <Panel id="causes" title="Pourquoi Instagram peut les étiqueter" count={plural(sorted.length, "cause", "causes")}>
      <div className="causes">
        {sorted.map(({ cause, items: group }) => {
          const tone = LEVEL[cause.level].tone;
          return (
            <article key={cause.id} className="cause">
              <div className="cause-text">
                <h3>{cause.title}</h3>
                <p className="cause-meta"><Label tone={tone}>{LEVEL[cause.level].label}</Label><span className="muted">{plural(group.length, "photo", "photos")}</span></p>
                <p className="prose">{cause.explanation}</p>
                {cause.fix && (
                  <div className="fix">
                    <p className="fix-title">La vraie solution</p>
                    <p className="prose">{cause.fix}</p>
                  </div>
                )}
                {cause.evidence.length > 0 && <ul className="evidence">{cause.evidence.map((e) => <li key={e}>{e}</li>)}</ul>}
              </div>
              <div className="cells">{group.map((i) => <Cell key={i.id} src={i.preview} name={i.file.name} tone={tone} />)}</div>
            </article>
          );
        })}
        {clean.length > 0 && (
          <article className="cause">
            <div className="cause-text">
              <h3>{plural(clean.length, "photo sans mention d'IA", "photos sans mention d'IA")}</h3>
              <p className="cause-meta"><Label tone="ok">Rien à retirer</Label></p>
              <p className="prose muted">Rien à retirer pour l'étiquette. Si Instagram les étiquette quand même, la cause n'est pas dans le fichier : la plateforme a pu analyser l'image elle-même.</p>
            </div>
            <div className="cells">{clean.map((i) => <Cell key={i.id} src={i.preview} name={i.file.name} tone="ok" />)}</div>
          </article>
        )}
      </div>
    </Panel>
  );
}

function FileRow({ item, mode, onChange }: { item: Item; mode: CleanMode; onChange: (patch: Partial<Item>) => void }) {
  const { report } = item;
  const verdict = report ? VERDICT[report.verdict] : null;
  const cause = report?.causes[0];
  const credit = report && (report.credits.copyright ?? report.credits.author);
  const detailId = `detail-${item.id}`;
  return (
    <li className={`file${item.expanded ? " file-open" : ""}`}>
      <div className="file-row">
        {report && !item.result && (mode === "all" || needsAction(report)) ? (
          <input type="checkbox" checked={item.selected} onChange={(e) => onChange({ selected: e.target.checked })} aria-label={`Inclure ${item.file.name} dans le nettoyage`} />
        ) : (
          <span className="check-slot" />
        )}
        <span className={`cell cell-sm${verdict && !item.error ? ` cell-${item.result ? "ok" : verdict.tone}` : ""}`}><img src={item.preview} alt="" onError={(e) => (e.currentTarget.style.visibility = "hidden")} /></span>
        <div className="file-name">
          <span className="name">{item.file.name}</span>
          <span className="small muted tabular">{report ? FORMAT_LABEL[report.format] : "…"} · {formatSize(item.file.size)}</span>
        </div>
        <div className="file-state">
          {item.error ? (
            <Label tone="info">Illisible</Label>
          ) : item.result ? (
            <Label tone="ok">Copie prête</Label>
          ) : verdict ? (
            <Label tone={verdict.tone}>{verdict.label}</Label>
          ) : (
            <span className="muted small">Analyse…</span>
          )}
          <span className="file-summary small">{item.error ?? (cause ? cause.short : report ? "Rien à retirer" : "")}</span>
        </div>
        {report && (
          <button type="button" className="icon-btn" aria-expanded={item.expanded} aria-controls={detailId} aria-label={item.expanded ? `Masquer le détail de ${item.file.name}` : `Afficher le détail de ${item.file.name}`} onClick={() => onChange({ expanded: !item.expanded })}>
            <Disclosure open={item.expanded} />
          </button>
        )}
      </div>

      {item.expanded && report && (
        <div className="file-detail" id={detailId}>
          {report.causes.map((c) => (
            <div key={c.id} className="note">
              <p className="note-title"><i className={`swatch swatch-${LEVEL[c.level].tone}`} aria-hidden="true" />{c.title}</p>
              <p className="prose">{c.explanation}</p>
              {c.fix && <p className="prose"><strong>La vraie solution :</strong> {c.fix}</p>}
            </div>
          ))}
          {report.verdict === "generative" && !item.result && (
            <label className="check">
              <input type="checkbox" checked={item.acknowledged} onChange={(e) => onChange({ acknowledged: e.target.checked })} />
              Retirer la mention quand même pour cette photo
            </label>
          )}
          <dl className="meta">
            <dt>Copyright</dt>
            <dd>{credit ? <>Gardé : <strong>{credit}</strong></> : "Aucun copyright dans ce fichier. Vous pouvez l'ajouter dans Lightroom, panneau Métadonnées, avant l'export."}</dd>
          </dl>
          <FileMap report={report} mode={mode} caption="Ce que contient le fichier" />
          {report.warnings.map((w) => (
            <p key={w} className="note note-row"><Info />{w}</p>
          ))}
          <details>
            <summary><Disclosure open={false} />Détails techniques</summary>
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
                <div className="stack-tight">
                  <span className="strong">{f.title}</span>
                  {f.detail && <span className="mono small detail">{f.detail}</span>}
                  <span className="muted">{EXPLAIN[f.kind]}</span>
                </div>
              </th>
              <td className="mono small">{f.location}</td>
              <td>{f.tool ?? "—"}</td>
              <td><Label tone={EFFECT[f.severity].tone}>{EFFECT[f.severity].label}</Label></td>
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
      <div className="title-row">
        <h1>{plural(items.length, "copie prête", "copies prêtes")}</h1>
        <p className="muted">Les originaux n'ont pas changé. Les copies gardent le nom d'origine.</p>
      </div>
      <div className="workspace">
        <div className="content">
          {allIdentical && (
            <p className="proof"><Check /><span><strong>Vos photos sont identiques à l'octet près</strong> : aucune perte de qualité. Seules les infos cachées ont changé.</span></p>
          )}
          <Panel id="copies" title="Copies" count={items.length}>
            <ul className="files">
              {items.map((item) => {
                const r = item.result!;
                return (
                  <li key={item.id} className="file">
                    <div className="file-row file-row-copy">
                      <span className={`cell cell-sm cell-${VERDICT[r.after.verdict].tone}`}><img src={item.output!.url} alt="" onError={(e) => (e.currentTarget.style.visibility = "hidden")} /></span>
                      <div className="file-name">
                        <span className="name">{item.file.name}</span>
                        <span className="small muted tabular">{formatSize(item.file.size)} → {formatSize(r.bytes.length)} · {plural(r.removed.length, "élément retiré", "éléments retirés")}</span>
                      </div>
                      <div className="file-state">
                        <Label tone={VERDICT[r.after.verdict].tone}>{VERDICT[r.after.verdict].label}</Label>
                      </div>
                      <a className="btn btn-quiet" href={item.output!.url} download={item.file.name}><Download />Télécharger</a>
                    </div>
                    <details className="file-detail">
                      <summary><Disclosure open={false} />Preuve et détails</summary>
                      <div className="maps">
                        <FileMap report={r.before} mode={r.mode} caption="Avant" interactive={false} />
                        <FileMap report={r.after} mode={r.mode} caption="Après" interactive={false} />
                      </div>
                      <dl className="meta meta-wide">
                        <dt>SHA-256 des pixels, avant</dt><dd className="mono hash">{r.before.imageDigest}</dd>
                        <dt>Après</dt>
                        <dd className="mono hash">
                          {r.after.imageDigest}{" "}
                          {r.imageDataIdentical ? <span className="verdict tone-ok"><Check />identique</span> : <span className="verdict tone-danger">différente</span>}
                        </dd>
                        {item.output!.decodes !== null && (<><dt>Affichage</dt><dd>{item.output!.decodes ? "Le navigateur affiche bien la copie." : "Le navigateur n'affiche pas la copie."}</dd></>)}
                      </dl>
                      <div className="lists">
                        <section>
                          <h3>Retiré ({r.removed.length})</h3>
                          <ul>{r.removed.map((f, i) => <li key={i}><span>{f.title}</span> <span className="mono small muted">{f.location}</span></li>)}</ul>
                        </section>
                        <section>
                          <h3>Gardé ({r.kept.length})</h3>
                          <ul>{r.kept.length ? r.kept.map((f, i) => <li key={i}><span>{f.title}</span> <span className="mono small muted">{f.location}</span></li>) : <li className="muted">Rien d'autre que la photo et son profil de couleur.</li>}</ul>
                        </section>
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </Panel>
          <Notice />
        </div>

        <aside className="side side-first" aria-label="Enregistrer les copies">
          <section className="pnl">
            <header className="pnl-head"><h2>Enregistrer</h2></header>
            <div className="pnl-body side-body">
              <button type="button" className="btn btn-primary btn-wide" onClick={downloadZip}><Download />Tout télécharger (.zip)</button>
              {canPickFolder && (
                <button type="button" className="btn btn-quiet btn-wide" onClick={() => saveToFolder(items).then((n) => n && setSaved(`${plural(n, "copie enregistrée", "copies enregistrées")} dans le dossier choisi.`)).catch(() => {})}>
                  Enregistrer dans un dossier…
                </button>
              )}
              {saved && <p className="small tone-ok" role="status">{saved}</p>}
              <button type="button" className="btn btn-quiet btn-wide" onClick={onAdd}><Plus />Autres photos</button>
              <button type="button" className="btn btn-quiet btn-wide" onClick={onBack}>Retour à l'analyse</button>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
