import { Button, buttonVariants, toast } from "@heroui/react";
import { useState, type CSSProperties } from "react";
import type { Item } from "./App";
import { FileMap } from "./FileMap";
import { AddIcon, Chevron, DownloadIcon, FolderIcon, Mark } from "./icons";
import { VERDICT, formatSize, nb, plural } from "./text";
import { Notice, Pill } from "./ui";
import { zip } from "./zip";

type DirectoryPicker = (options: object) => Promise<FileSystemDirectoryHandle>;
type Writable = { write: (data: BlobPart) => Promise<void>; close: () => Promise<void> };

const directoryPicker = () => (window as unknown as { showDirectoryPicker?: DirectoryPicker }).showDirectoryPicker;

async function saveToFolder(items: Item[]): Promise<number> {
  const picker = directoryPicker();
  if (!picker) return 0;
  const folder = await picker({ mode: "readwrite", id: "provenote-export" });
  for (const item of items) {
    const handle = await folder.getFileHandle(item.file.name, { create: true });
    const writable = await (handle as unknown as { createWritable: () => Promise<Writable> }).createWritable();
    await writable.write(item.result!.bytes as BlobPart);
    await writable.close();
  }
  return items.length;
}

function downloadZip(items: Item[]) {
  const url = URL.createObjectURL(zip(items.map((i) => ({ name: i.file.name, bytes: i.result!.bytes }))));
  const a = document.createElement("a");
  a.href = url;
  a.download = "provenote.zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function Copy({ item, index }: { item: Item; index: number }) {
  const [open, setOpen] = useState(false);
  const r = item.result!;
  const verdict = VERDICT[r.after.verdict];
  const id = `proof-${item.id}`;
  return (
    <li className="file" style={{ "--i": index } as CSSProperties}>
      <div className="file-row file-row-copy">
        <span className={`thumb thumb-sm thumb-${verdict.tone}`}>
          {item.preview && <img src={item.preview} alt="" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />}
        </span>
        <div className="file-main">
          <span className="file-name">{item.file.name}</span>
          <span className="small muted">
            {formatSize(item.file.size)} → {formatSize(r.bytes.length)} · {plural(r.removed.length, "élément retiré", "éléments retirés")}
          </span>
        </div>
        <span className="file-state">
          <Pill tone={verdict.tone}>{verdict.label}</Pill>
        </span>
        <a className={`${buttonVariants({ variant: "outline" })} btn-outline`} href={item.output!.url} download={item.file.name}>
          <DownloadIcon />
          Télécharger
          <span className="sr-only"> {item.file.name}</span>
        </a>
      </div>
      <Button variant="ghost" className="disclose" aria-expanded={open} aria-controls={id} onPress={() => setOpen(!open)}>
        <Chevron open={open} />
        Preuve et détails
      </Button>
      {open && (
        <div className="file-detail" id={id}>
          <div className="maps">
            <FileMap report={r.before} mode={r.mode} caption="Avant" interactive={false} />
            <FileMap report={r.after} mode={r.mode} caption="Après" interactive={false} />
          </div>
          <dl className="hashes">
            <dt>Empreinte SHA-256 des pixels, avant</dt>
            <dd className="mono">{r.before.imageDigest}</dd>
            <dt>Après</dt>
            <dd className="mono">{r.after.imageDigest}</dd>
            <dt>Résultat</dt>
            <dd className="hash-verdict">
              <Mark tone={r.imageDataIdentical ? "ok" : "danger"} size={20} />
              {r.imageDataIdentical ? "Identiques : l'image n'a pas changé." : "Différentes : l'image a changé."}
            </dd>
            {item.output!.decodes !== null && (
              <>
                <dt>Affichage</dt>
                <dd>{item.output!.decodes ? "Le navigateur affiche bien la copie." : "Le navigateur n'affiche pas la copie."}</dd>
              </>
            )}
          </dl>
          <div className="lists">
            <section>
              <h3 className="h5">{nb(`Retiré (${r.removed.length})`)}</h3>
              <ul>
                {r.removed.map((f, i) => (
                  <li key={i}>
                    <Mark tone="danger" size={18} />
                    <span>
                      {f.title} <span className="mono small muted">{f.location}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="h5">{nb(`Gardé (${r.kept.length})`)}</h3>
              <ul>
                {r.kept.length ? (
                  r.kept.map((f, i) => (
                    <li key={i}>
                      <Mark tone="ok" size={18} />
                      <span>
                        {f.title} <span className="mono small muted">{f.location}</span>
                      </span>
                    </li>
                  ))
                ) : (
                  <li className="muted">{nb("Rien d'autre que l'image et son profil de couleur.")}</li>
                )}
              </ul>
            </section>
          </div>
        </div>
      )}
    </li>
  );
}

export function Cleaned({ items, onBack, onAdd }: { items: Item[]; onBack: () => void; onAdd: () => void }) {
  const allIdentical = items.every((i) => i.result?.imageDataIdentical);
  const canPickFolder = typeof directoryPicker() === "function";
  const save = () =>
    saveToFolder(items)
      .then((n) => n && toast.success(nb(`${plural(n, "copie enregistrée", "copies enregistrées")} dans le dossier choisi.`)))
      .catch((e: Error) => e.name !== "AbortError" && toast.danger("Enregistrement impossible", { description: e.message }));
  return (
    <div className="wrap results">
      <div className="results-main">
        <h1 className="h1-app" tabIndex={-1}>{nb(plural(items.length, "copie prête", "copies prêtes"))}</h1>
        <p className="lead-sm">{nb("Les originaux n'ont pas changé. Les copies gardent le nom d'origine.")}</p>
        {allIdentical && (
          <p className="proof">
            <Mark tone="ok" />
            <span>
              <strong>{nb("Les pixels sont identiques à l'octet près.")}</strong> {nb("Aucune perte de qualité : seules les métadonnées ont changé.")}
            </span>
          </p>
        )}
        <ul className="files copies">
          {items.map((item, index) => (
            <Copy key={item.id} item={item} index={index} />
          ))}
        </ul>
        <Notice />
      </div>

      <aside className="results-side" aria-labelledby="save-titre">
        <h2 id="save-titre" className="h3">Enregistrer les copies</h2>
        <Button variant="primary" size="lg" fullWidth onPress={() => downloadZip(items)}>
          <DownloadIcon />
          Tout télécharger (.zip)
        </Button>
        {canPickFolder && (
          <Button variant="outline" size="lg" fullWidth className="btn-outline" onPress={save}>
            <FolderIcon />
            Enregistrer dans un dossier…
          </Button>
        )}
        <Button variant="outline" size="lg" fullWidth className="btn-outline" onPress={onAdd}>
          <AddIcon />
          Autres photos
        </Button>
        <Button variant="ghost" className="link-btn" onPress={onBack}>
          Retour à l'analyse
        </Button>
      </aside>
    </div>
  );
}
