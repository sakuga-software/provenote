import { Button, toast, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import type { Cause, CleanMode, Finding } from "@provenote/core";
import { needsAction, type Item } from "./App";
import { FileMap } from "./FileMap";
import { BroomIcon, Chevron, CopyIcon, EraserIcon, FolderIcon, MagicIcon, Mark } from "./icons";
import { EFFECT, EXPLAIN, FORMAT_LABEL, LEVEL, MODE_LABEL, MODE_TEXT, VERDICT, fate, formatSize, nb, plural, type Tone } from "./text";
import type { CSSProperties } from "react";
import { CheckField, Notice, Pill } from "./ui";

const ORDER = { generative: 0, label: 1, provenance: 2 } as const;

function groupByCause(items: Item[]) {
  const groups = new Map<string, { cause: Cause; items: Item[] }>();
  for (const item of items)
    for (const cause of item.report?.causes ?? []) {
      const group = groups.get(cause.id) ?? { cause, items: [] };
      group.items.push(item);
      groups.set(cause.id, group);
    }
  return [...groups.values()].sort((a, b) => ORDER[a.cause.level] - ORDER[b.cause.level] || b.items.length - a.items.length);
}

function headline(items: Item[]): { title: string; text: string } {
  const done = items.filter((i) => i.report);
  const sure = done.filter((i) => i.report!.verdict === "generative").length;
  const maybe = done.filter((i) => i.report!.verdict === "ai-label").length;
  const history = done.filter((i) => i.report!.verdict === "provenance").length;
  const clean = done.filter((i) => i.report!.verdict === "clean").length;
  const n = items.length;
  const flagged = sure + maybe;
  const rest = clean ? ` ${plural(clean, "photo n'a", "photos n'ont")} rien à retirer.` : "";
  if (flagged === 0 && history === 0) return { title: nb(`Aucune mention d'IA sur ${plural(n, "photo", "photos")}`), text: "Rien à retirer pour l'étiquette." };
  if (flagged === 0) return { title: nb(`${plural(history, "photo", "photos")} sur ${n} ${history > 1 ? "montrent" : "montre"} un historique de retouche`), text: nb(`L'historique ne devrait pas déclencher l'étiquette, mais il dit avec quoi la photo a été retouchée.${rest}`) };
  const verb = sure === flagged ? (flagged > 1 ? "seront étiquetées" : "sera étiquetée") : flagged > 1 ? "peuvent être étiquetées" : "peut être étiquetée";
  const title = flagged === n ? `${n > 1 ? `Les ${n} photos` : "Cette photo"} ${verb}` : `${flagged} ${flagged > 1 ? "photos" : "photo"} sur ${n} ${verb}`;
  return { title: nb(title), text: nb(`${plural(groupByCause(items).length, "cause", "causes")}.${rest}`) };
}

const CAUSE_ICON: Record<string, typeof EraserIcon> = {
  "lightroom-remove-genai": EraserIcon,
  "lightroom-settings-genai": EraserIcon,
  "c2pa-ai-created": MagicIcon,
  "c2pa-ai-edited": MagicIcon,
  "c2pa-composite": MagicIcon,
  "iptc-source-generative": MagicIcon,
  "generator-parameters": MagicIcon,
};

function copyNames(items: Item[]) {
  // Lightroom: Library filter, Text, Filename, Contains. A space separates the names, so the filter finds any of them.
  const names = items.map((i) => i.file.name.replace(/\.[^.]+$/, ""));
  navigator.clipboard.writeText(names.join(" ")).then(
    () => toast(nb(`${plural(names.length, "nom copié", "noms copiés")}`), { description: nb("Dans Lightroom : filtre de la bibliothèque, Texte, Nom de fichier, Contient. Collez la liste.") }),
    () => toast.danger("La copie a échoué", { description: "Le navigateur refuse l'accès au presse-papiers." }),
  );
}

function Thumb({ item, tone }: { item: Item; tone: Tone }) {
  return (
    <span className={`thumb thumb-${tone}`}>
      {item.preview && <img src={item.preview} alt={item.file.name} onError={(e) => (e.currentTarget.style.visibility = "hidden")} />}
    </span>
  );
}

function Groups({ items }: { items: Item[] }) {
  const groups = groupByCause(items);
  const clean = items.filter((i) => i.report && i.report.causes.length === 0);
  return (
    <>
      {groups.map(({ cause, items: group }, index) => {
        const level = LEVEL[cause.level];
        const Icon = CAUSE_ICON[cause.id];
        const lightroom = cause.id.startsWith("lightroom");
        return (
          <section key={cause.id} className="group" style={{ "--i": index } as CSSProperties} aria-labelledby={`g-${cause.id}`}>
            <div className="group-head">
              <h2 id={`g-${cause.id}`} className="group-title">
                {Icon && <Icon className="group-icon" />}
                <span>{nb(cause.title)}</span>
              </h2>
              <Pill tone={level.tone}>{level.label}</Pill>
            </div>
            <div className="thumbs">{group.map((i) => <Thumb key={i.id} item={i} tone={level.tone} />)}</div>
            <p className="prose">{nb(cause.explanation)}</p>
            {cause.fix && (
              <div className="fix">
                <p className="fix-text">
                  <strong>{nb("La vraie solution : ")}</strong>
                  {nb(cause.fix)}
                </p>
                <Button variant="primary" onPress={() => copyNames(group)}>
                  <CopyIcon />
                  {lightroom ? "Copier les noms pour Lightroom" : "Copier les noms des photos"}
                </Button>
              </div>
            )}
            {cause.evidence.length > 0 && <p className="small muted">{nb(cause.evidence.join(" · "))}</p>}
          </section>
        );
      })}
      {clean.length > 0 && (
        <section className="group" style={{ "--i": groups.length } as CSSProperties} aria-labelledby="g-clean">
          <div className="group-head">
            <h2 id="g-clean" className="group-title">{nb(plural(clean.length, "photo sans mention d'IA", "photos sans mention d'IA"))}</h2>
            <Pill tone="ok">{clean.length > 1 ? "Prêtes à publier" : "Prête à publier"}</Pill>
          </div>
          <div className="thumbs">{clean.map((i) => <Thumb key={i.id} item={i} tone="ok" />)}</div>
          <p className="prose">{nb("Rien à retirer. Si Instagram les étiquette quand même, la cause n'est pas dans le fichier : la plateforme a pu analyser l'image elle-même.")}</p>
        </section>
      )}
    </>
  );
}

function FindingRow({ f, mode }: { f: Finding; mode: CleanMode }) {
  const effect = EFFECT[f.severity];
  return (
    <li className="finding">
      <Mark tone={effect.tone} size={20} />
      <div className="finding-main">
        <p>
          <strong>{f.title}</strong>
          <span className="sr-only">{` (${effect.label})`}</span>
        </p>
        <p className="small muted">{nb(EXPLAIN[f.kind])}</p>
        {f.detail && <p className="mono small detail">{f.detail}</p>}
        <p className="small muted">
          <span className="mono">{f.location}</span>
          {f.tool ? ` · ${f.tool}` : ""}
        </p>
      </div>
      <span className={`finding-fate${f.removedBy.includes(mode) ? " strong" : " muted"}`}>{fate(f, mode)}</span>
    </li>
  );
}

function FileRow({ item, mode, onChange }: { item: Item; mode: CleanMode; onChange: (patch: Partial<Item>) => void }) {
  const { report } = item;
  const verdict = report ? VERDICT[report.verdict] : null;
  const credit = report && (report.credits.copyright ?? report.credits.author);
  const detailId = `detail-${item.id}`;
  const selectable = report && !item.result && (mode === "all" || needsAction(report));
  return (
    <li className="file">
      <div className="file-row">
        <span className="file-check">
          {selectable && <CheckField isSelected={item.selected} onChange={(selected) => onChange({ selected })} label={`Inclure ${item.file.name} dans le nettoyage`} />}
        </span>
        <span className={`thumb thumb-sm${verdict ? ` thumb-${item.result ? "ok" : verdict.tone}` : ""}`}>
          {item.preview && <img src={item.preview} alt="" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />}
        </span>
        <div className="file-main">
          <span className="file-name">{item.file.name}</span>
          <span className="small muted">
            {report ? FORMAT_LABEL[report.format] : "…"} · {formatSize(item.file.size)}
            {report?.causes[0] ? ` · ${nb(report.causes[0].short)}` : ""}
          </span>
        </div>
        <span className="file-state">
          {item.error ? (
            <Pill tone="info">Illisible</Pill>
          ) : item.result ? (
            <Pill tone="ok">Copie prête</Pill>
          ) : verdict ? (
            <Pill tone={verdict.tone}>{verdict.label}</Pill>
          ) : (
            <span className="small muted">Analyse…</span>
          )}
        </span>
        {report && (
          <Button
            variant="ghost"
            isIconOnly
            className="icon-btn"
            aria-expanded={item.expanded}
            aria-controls={detailId}
            aria-label={item.expanded ? `Masquer le détail de ${item.file.name}` : `Afficher le détail de ${item.file.name}`}
            onPress={() => onChange({ expanded: !item.expanded })}
          >
            <Chevron open={item.expanded} />
          </Button>
        )}
      </div>
      {item.error && <p className="small muted file-error">{item.error}</p>}

      {item.expanded && report && (
        <div className="file-detail" id={detailId}>
          {report.verdict === "generative" && !item.result && (
            <CheckField isSelected={item.acknowledged} onChange={(acknowledged) => onChange({ acknowledged })}>
              Retirer la mention quand même pour cette photo
            </CheckField>
          )}
          <p className="small">
            {credit ? (
              <>
                {nb("Copyright gardé : ")}
                <strong>{credit}</strong>
              </>
            ) : (
              nb("Aucun copyright dans ce fichier. Vous pouvez l'ajouter dans Lightroom, panneau Métadonnées, avant l'export.")
            )}
          </p>
          <FileMap report={report} mode={mode} caption="Métadonnées et image, dans l'ordre du fichier" />
          {report.warnings.map((w) => (
            <p key={w} className="small note">{nb(w)}</p>
          ))}
          <h3 className="h5">Ce que disent les métadonnées</h3>
          {report.findings.length ? (
            <ul className="findings">{report.findings.map((f, i) => <FindingRow key={i} f={f} mode={mode} />)}</ul>
          ) : (
            <p className="muted">Aucune métadonnée trouvée.</p>
          )}
        </div>
      )}
    </li>
  );
}

interface AuditProps {
  items: Item[];
  mode: CleanMode;
  setMode: (mode: CleanMode) => void;
  removeSoftware: boolean;
  setRemoveSoftware: (value: boolean) => void;
  wanted: number;
  busy: boolean;
  analysing: boolean;
  onClean: () => void;
  onChange: (id: number, patch: Partial<Item>) => void;
  onShowCopies?: () => void;
}

export function Audit({ items, mode, setMode, removeSoftware, setRemoveSoftware, wanted, busy, analysing, onClean, onChange, onShowCopies }: AuditProps) {
  const head = analysing ? { title: nb(`Analyse de ${plural(items.length, "photo", "photos")}…`), text: "" } : headline(items);
  const cleanLabel = busy ? "Nettoyage…" : analysing ? "Analyse…" : wanted === 0 ? "Rien à nettoyer" : `Nettoyer ${plural(wanted, "photo", "photos")}`;
  const cleanButton = (
    <Button variant="primary" size="lg" fullWidth isDisabled={wanted === 0 || busy || analysing} onPress={onClean} className="btn-clean">
      <BroomIcon />
      {cleanLabel}
    </Button>
  );
  return (
    <div className="wrap results">
      <div className="results-main">
        <h1 className="h1-app" tabIndex={-1}>{head.title}</h1>
        {head.text && <p className="lead-sm">{head.text}</p>}
        {onShowCopies && (
          <p>
            <Button variant="ghost" className="link-btn" onPress={onShowCopies}>Voir les copies prêtes</Button>
          </p>
        )}
        <Groups items={items} />
        <section className="photos" aria-labelledby="photos-titre">
          <h2 id="photos-titre" className="h3">Photo par photo</h2>
          <ul className="files">
            {items.map((item) => (
              <FileRow key={item.id} item={item} mode={mode} onChange={(patch) => onChange(item.id, patch)} />
            ))}
          </ul>
        </section>
        <Notice />
      </div>

      <aside className="results-side" aria-labelledby="side-titre">
        <h2 id="side-titre" className="h3">Nettoyer les copies</h2>
        <ToggleButtonGroup
          aria-label="Ce que la copie retire"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={new Set([mode])}
          onSelectionChange={(keys) => setMode([...keys][0] as CleanMode)}
          fullWidth
          className="seg"
        >
          <ToggleButton id="targeted">{MODE_LABEL.targeted}</ToggleButton>
          <ToggleButton id="all">{MODE_LABEL.all}</ToggleButton>
        </ToggleButtonGroup>
        <p className="prose">{nb(MODE_TEXT[mode])}</p>
        {mode === "targeted" && (
          <CheckField isSelected={removeSoftware} onChange={setRemoveSoftware}>
            {nb("Effacer aussi le nom du logiciel d'export. Lien avec l'étiquette non confirmé.")}
          </CheckField>
        )}
        <div className="side-clean">{cleanButton}</div>
        <p className="side-note small muted">
          <FolderIcon />
          <span>{nb("Vous téléchargez des copies, sous le même nom. Vos originaux ne changent pas.")}</span>
        </p>
      </aside>

      <div className="mobile-bar">{cleanButton}</div>
    </div>
  );
}
