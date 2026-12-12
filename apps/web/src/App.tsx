import { AlertDialog, Button, toast } from "@heroui/react";
import type { AuditReport, CleanMode, CleanResult } from "@provenote/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { Audit } from "./Audit";
import { Cleaned } from "./Cleaned";
import { MAC_URL, SOURCE_URL } from "./content";
import { auditFile, cleanFile } from "./engine";
import { readWithProgress } from "./files";
import { ACCEPT, createIntake } from "./intake";
import { AddIcon, Logo } from "./icons";
import { Landing } from "./Landing";
import { nb, plural } from "./text";
import { previewUrl } from "./thumbnail";

export interface Item {
  id: number;
  file: File;
  preview?: string;
  /** Fraction of the file read, from 0 to 1. */
  read: number;
  bytes?: Uint8Array;
  report?: AuditReport;
  error?: string;
  selected: boolean;
  acknowledged: boolean;
  expanded: boolean;
  result?: CleanResult;
  output?: { url: string; name: string; decodes: boolean | null };
}

export type View = "home" | "audit" | "cleaned";

let nextId = 1;

export function needsAction(report?: AuditReport): boolean {
  return !!report && report.findings.some((f) => f.removedBy.includes("targeted"));
}

export const isDone = (i: Item) => !!i.report || !!i.error;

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
  const [view, setView] = useState<View>("home");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const removeSoftwareRef = useRef(removeSoftware);
  const viewRef = useRef(view);

  const update = (id: number, patch: Partial<Item>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  useEffect(() => {
    if (removeSoftwareRef.current === removeSoftware) return;
    removeSoftwareRef.current = removeSoftware;
    for (const item of items) {
      if (!item.bytes || item.result) continue;
      auditFile(item.bytes.slice(), removeSoftware).then((report) => update(item.id, { report, selected: needsAction(report) }));
    }
  }, [removeSoftware]);

  useEffect(() => {
    if (viewRef.current === view) return;
    viewRef.current = view;
    window.scrollTo({ top: 0 });
    document.querySelector<HTMLElement>("main h1")?.focus();
  }, [view]);

  const addFiles = useCallback((images: File[]) => {
    setView((v) => (v === "cleaned" ? "audit" : v));
    for (const file of images) {
      const id = nextId++;
      const item: Item = { id, file, read: 0, selected: true, acknowledged: false, expanded: false };
      setItems((current) => [...current, item]);
      previewUrl(file).then((preview) => update(id, { preview }));
      readWithProgress(file, (read) => update(id, { read }))
        .then((bytes) => {
          update(id, { bytes, read: 1 });
          return auditFile(bytes.slice(), removeSoftwareRef.current);
        })
        .then((report) => update(id, { report, selected: needsAction(report) }))
        .catch((e: Error) => update(id, { error: e.message || "Fichier illisible", selected: false, read: 1 }));
    }
  }, []);

  const intake = useRef<ReturnType<typeof createIntake>>(null);

  useEffect(() => {
    const created = createIntake(document.body, {
      onFiles: addFiles,
      onDragging: setDragging,
      onRejected: (names) => toast.danger(nb(`${plural(names.length, "fichier ignoré", "fichiers ignorés")}`), { description: nb(`provenote lit les photos JPEG, PNG, WebP et HEIC. Ignoré : ${names.slice(0, 3).join(", ")}${names.length > 3 ? "…" : ""}`) }),
    });
    intake.current = created;
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) created.add(files);
    };
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("paste", onPaste);
      created.destroy();
    };
  }, [addFiles]);

  const wants = (i: Item) => !!i.report && !i.result && i.selected && (mode === "all" || needsAction(i.report));
  const wanted = items.filter(wants);
  const needsAck = wanted.filter((i) => i.report!.verdict === "generative" && !i.acknowledged);
  const ready = wanted.filter((i) => !needsAck.includes(i));
  const cleaned = items.filter((i) => i.result);
  const analysing = items.some((i) => !isDone(i));

  const requestClean = () => (needsAck.length ? setConfirming(true) : runClean(wanted));

  const runClean = async (targets: Item[]) => {
    setConfirming(false);
    setBusy(true);
    for (const item of targets) {
      const result = await cleanFile(item.bytes!.slice(), mode, removeSoftware);
      const blob = new Blob([result.bytes as BlobPart], { type: item.file.type || "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      update(item.id, { result, output: { url, name: item.file.name, decodes: await decodes(blob, result.before.format) } });
    }
    setBusy(false);
    setView("cleaned");
  };

  const pick = () => input.current?.click();

  return (
    <div className="page">
      <a className="skip" href="#contenu">Aller au contenu</a>
      <header className="top">
        <a className="brand" href="./">
          <Logo size={30} />
          <span>provenote</span>
        </a>
        {view === "home" ? (
          <nav className="top-nav" aria-label="Sections">
            <a href="#avant-apres">Avant / après</a>
            <a href="#causes">D'où vient l'étiquette</a>
            <a href="#questions">Questions</a>
            <a href={MAC_URL}>App Mac</a>
          </nav>
        ) : (
          <Button variant="outline" className="btn-outline" onPress={pick}>
            <AddIcon />
            Ajouter des photos
          </Button>
        )}
      </header>

      <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => {
          if (e.target.files) intake.current?.add(Array.from(e.target.files));
          e.target.value = "";
        }} />

      <main id="contenu">
        <div key={view} className={view === "home" ? undefined : "view"}>
        {view === "home" ? (
          <Landing items={items} dragging={dragging} onPick={pick} onOpen={() => setView("audit")} />
        ) : view === "audit" ? (
          <Audit
            items={items}
            mode={mode}
            setMode={setMode}
            removeSoftware={removeSoftware}
            setRemoveSoftware={setRemoveSoftware}
            wanted={wanted.length}
            busy={busy}
            analysing={analysing}
            onClean={requestClean}
            onChange={update}
            onShowCopies={cleaned.length ? () => setView("cleaned") : undefined}
          />
        ) : (
          <Cleaned items={cleaned} onBack={() => setView("audit")} onAdd={pick} />
        )}
        </div>
      </main>

      {dragging && view !== "home" && (
        <div className="drop-overlay" aria-hidden="true">
          <span>Déposez pour analyser</span>
        </div>
      )}

      <AlertDialog.Backdrop isOpen={confirming} onOpenChange={setConfirming}>
        <AlertDialog.Container placement="center" size="md">
          <AlertDialog.Dialog className="confirm">
            <AlertDialog.Header>
              <AlertDialog.Heading>
                {nb(`${needsAck.length} photo${needsAck.length > 1 ? "s déclarent" : " déclare"} une retouche par IA générative`)}
              </AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p>
                {nb(
                  "Ces photos contiennent une vraie retouche faite par IA. provenote retire la mention, pas la retouche. Pour un fichier sans mention, vous pouvez aussi refaire la retouche sans IA, puis réexporter.",
                )}
              </p>
            </AlertDialog.Body>
            <AlertDialog.Footer className="confirm-actions">
              <Button variant="outline" className="btn-outline" slot="close">Annuler</Button>
              {ready.length > 0 && (
                <Button variant="outline" className="btn-outline" onPress={() => runClean(ready)}>
                  {`Nettoyer seulement les ${ready.length} autre${ready.length > 1 ? "s" : ""}`}
                </Button>
              )}
              <Button
                variant="primary"
                onPress={() => {
                  setItems((l) => l.map((i) => ({ ...i, acknowledged: true })));
                  runClean(wanted);
                }}
              >
                {`Tout accepter et nettoyer ${plural(wanted.length, "photo", "photos")}`}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>

      <footer className="foot">
        <div className="foot-inner">
          <span>
            provenote est gratuit et open source (licence MIT). <a href={SOURCE_URL}>Le code est sur GitHub</a>.
          </span>
          <a href={MAC_URL}>App Mac</a>
          <span>Photo d'exemple : Roberto Nickson, Unsplash.</span>
          <nav className="foot-legal" aria-label="Informations légales">
            <a href="/mentions-legales">Mentions légales</a>
            <a href="/confidentialite">Confidentialité</a>
            <a href="/conditions">Conditions d'utilisation</a>
            <a href="/licences">Licences et crédits</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
