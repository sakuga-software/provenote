import { Accordion, Button, ProgressBar, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { useState } from "react";
import { isDone, type Item } from "./App";
import hero from "./assets/hero.webp";
import square from "./assets/square.webp";
import { CAUSES, FAQ, HERO, SOURCE_URL } from "./content";
import { GalleryIcon, Mark } from "./icons";
import { nb, type Tone } from "./text";
import { Sticker } from "./ui";

const SR: Record<Tone, string> = { danger: "déclenche l'étiquette", ok: "sans effet", warn: "historique visible", info: "sans effet" };

/** What the demo photo of the README (Seance-02.jpg, made by scripts/make-demo.sh) declares. */
const DECLARES: { tone: Tone; name: string; value: string }[] = [
  { tone: "danger", name: "Content Credentials", value: "« modifié avec de l'IA générative »" },
  { tone: "danger", name: "Outil", value: "Supprimer de Lightroom, mode IA générative" },
  { tone: "ok", name: "Copyright", value: "© Roberto Nickson / Unsplash" },
  { tone: "ok", name: "Auteur", value: "Roberto Nickson" },
];

type Part = { tone: Tone | null; part: string; text: string; size: string };

const BEFORE: Part[] = [
  { tone: "danger", part: "Content Credentials", text: "« Adobe Remove Object », « Uses GenAI » : modifié avec de l'IA générative. C'est ce bloc qu'Instagram lit.", size: "156 Ko" },
  { tone: null, part: "EXIF", text: "Copyright, auteur, logiciel d'export.", size: "350 o" },
  { tone: null, part: "Tables", text: "Tables de compression du JPEG.", size: "213 o" },
  { tone: null, part: "Image", text: "2400 × 1600 pixels.", size: "229 Ko" },
];

const AFTER: Part[] = [
  { tone: "ok", part: "Content Credentials", text: "Retirées.", size: "0 o" },
  { tone: null, part: "EXIF", text: "Inchangé. Le copyright et l'auteur restent.", size: "350 o" },
  { tone: null, part: "Tables", text: "Inchangées.", size: "213 o" },
  { tone: null, part: "Image", text: "Copiée octet par octet, sans recompression.", size: "229 Ko" },
];

function Declared({ tone, name, value }: { tone: Tone; name: string; value: string }) {
  return (
    <li className="declared">
      <Mark tone={tone} />
      <span className="declared-text">
        <strong>{name}</strong> {nb(value)}
        <span className="sr-only">{` (${SR[tone]})`}</span>
      </span>
    </li>
  );
}

function rowState(item: Item): { tone: Tone | null; label: string } {
  if (item.error) return { tone: "info", label: "Illisible" };
  if (item.report) {
    const v = item.report.verdict;
    if (v === "generative" || v === "ai-label") return { tone: "danger", label: "Info IA" };
    if (v === "provenance") return { tone: "warn", label: "Historique" };
    return { tone: "ok", label: "Prête" };
  }
  if (item.read < 1) return { tone: null, label: nb(`Lecture… ${Math.round(item.read * 100)} %`) };
  return { tone: null, label: "Analyse…" };
}

function DropZone({ items, dragging, onPick, onOpen }: { items: Item[]; dragging: boolean; onPick: () => void; onOpen: () => void }) {
  const done = items.filter(isDone).length;
  const finished = items.length > 0 && done === items.length;
  return (
    <div className={`zone${dragging ? " zone-over" : ""}`}>
      <div className="zone-head">
        <GalleryIcon className="zone-icon" />
        <div className="zone-text">
          <p className="zone-title">{dragging ? "Déposez pour analyser" : "Déposez vos photos ou un dossier ici"}</p>
          <p className="zone-hint">
            {nb("JPEG, PNG, WebP et HEIC. Elles ne quittent pas votre ordinateur. Vérifiez-le : ")}
            <a href={SOURCE_URL}>le code est sur GitHub</a>.
          </p>
        </div>
        <Button variant={finished ? "outline" : "primary"} size="lg" className={finished ? "btn-outline" : undefined} onPress={onPick}>
          Choisir des photos
        </Button>
      </div>
      <div className="zone-status">
        <span className="strong" role="status">
          {items.length ? nb(`${done} ${items.length > 1 ? "photos" : "photo"} sur ${items.length} ${done > 1 ? "analysées" : "analysée"}`) : ""}
        </span>
        {finished ? (
          <Button variant="primary" size="lg" onPress={onOpen}>
            Voir le résultat
          </Button>
        ) : (
          !items.length && <a href="#avant-apres" className="strong">Voir un exemple</a>
        )}
      </div>
      {items.length > 0 && (
        <ul className="zone-rows">
          {items.map((item) => {
            const state = rowState(item);
            const value = item.report || item.error ? 100 : Math.round(item.read * 100);
            return (
              <li key={item.id} className="zone-row">
                {state.tone ? <Mark tone={state.tone} /> : <span className="spinner" aria-hidden="true" />}
                <div className="zone-row-main">
                  <div className="zone-row-line">
                    <span className="file-name mono">{item.file.name}</span>
                    <span className={`zone-row-state${state.tone ? ` tone-${state.tone}` : ""}`}>{state.label}</span>
                  </div>
                  <ProgressBar
                    aria-label={`${item.file.name} : ${state.label}`}
                    value={value}
                    isIndeterminate={!!item.bytes && !item.report && !item.error}
                    size="sm"
                    className={`progress progress-${state.tone ?? "busy"}`}
                  >
                    <ProgressBar.Track>
                      <ProgressBar.Fill />
                    </ProgressBar.Track>
                  </ProgressBar>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function BeforeAfter() {
  const [after, setAfter] = useState(false);
  const rows = after ? AFTER : BEFORE;
  return (
    <section id="avant-apres" className="band band-grey" aria-labelledby="avant-apres-titre">
      <div className="wrap stack-lg">
        <div className="section-head">
          <div className="section-intro">
            <h2 id="avant-apres-titre" className="h2">Le même fichier, avant et après</h2>
            <p className="lead-sm">{nb("Une photo de démo, exportée avec la mention qu'écrit l'outil Supprimer de Lightroom en mode IA générative.")}</p>
          </div>
          <ToggleButtonGroup
            aria-label="Version du fichier"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={new Set([after ? "after" : "before"])}
            onSelectionChange={(keys) => setAfter(keys.has("after"))}
            className="seg seg-white"
          >
            <ToggleButton id="before">Avant</ToggleButton>
            <ToggleButton id="after">Après</ToggleButton>
          </ToggleButtonGroup>
        </div>
        <div className="ba">
          <figure className="post">
            <div className="post-head">
              <span className="post-avatar" aria-hidden="true" />
              <div>
                <p className="strong small">votre_compte</p>
                {after ? <p className="small muted">Sans étiquette</p> : <p className="small strong tone-danger">Info IA</p>}
              </div>
            </div>
            <div className="post-photo">
              <img src={square} alt="Une femme de dos dans un canoë, sur un lac turquoise bordé de sapins." width={800} height={800} />
              <Sticker peeled={after} className="sticker-sm" />
            </div>
            <figcaption className="small">
              {after ? nb("Publiée sans étiquette. Même photo, même netteté.") : nb("Une poussière effacée dans Lightroom a suffi.")}
            </figcaption>
          </figure>
          <div className="parts" aria-live="polite">
            <p className="strong">{nb("Seance-02.jpg : métadonnées et image")}</p>
            <ul>
              {rows.map((r) => (
                <li key={r.part} className="part">
                  {r.tone ? <Mark tone={r.tone} size={18} /> : <span className="dot" aria-hidden="true" />}
                  <span className="part-name">{r.part}</span>
                  <span className="part-text">
                    {nb(r.text)}
                    {r.tone && <span className="sr-only">{` (${r.tone === "danger" ? SR.danger : "retiré"})`}</span>}
                  </span>
                  <span className="part-size mono">{nb(r.size)}</span>
                </li>
              ))}
            </ul>
            <p className="small">
              {nb("Empreinte SHA-256 des pixels : ")}
              <span className="mono">9b97ad…d644e4</span>
              {nb(", la même avant et après.")}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Landing({ items, dragging, onPick, onOpen }: { items: Item[]; dragging: boolean; onPick: () => void; onOpen: () => void }) {
  return (
    <>
      <section className="wrap hero">
        <div className="hero-main">
          <h1 className="h1" tabIndex={-1}>{HERO.title}</h1>
          <p className="lead">{HERO.lead}</p>
          <DropZone items={items} dragging={dragging} onPick={onPick} onOpen={onOpen} />
        </div>
        <figure className="hero-figure">
          <div className="frame">
            <img src={hero} alt="Une femme de dos dans un canoë, sur un lac turquoise bordé de sapins." width={960} height={1200} />
            <figcaption>
              <p className="small strong muted">Ce que disent les métadonnées</p>
              <ul>
                {DECLARES.map((d) => (
                  <Declared key={d.name} {...d} />
                ))}
              </ul>
              <p className="credit">Photo : Roberto Nickson, Unsplash</p>
            </figcaption>
          </div>
          <Sticker />
        </figure>
      </section>

      <BeforeAfter />

      <section id="causes" className="wrap split" aria-labelledby="causes-titre">
        <div className="section-intro">
          <h2 id="causes-titre" className="h2">D'où vient l'étiquette</h2>
          <p className="lead-sm">
            {nb("Meta lit deux standards de métadonnées : les Content Credentials (C2PA) et l'IPTC. provenote reconnaît ces causes et vous dit quoi faire pour chacune.")}
          </p>
        </div>
        <ul className="rules">
          {CAUSES.map((c) => (
            <li key={c.title} className="cause-row">
              <div className="cause-what">
                <h3 className="h4">{c.title}</h3>
                <p>{c.text}</p>
              </div>
              <p className="cause-fix">
                <strong>{nb("Que faire : ")}</strong>
                {c.fix}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="band band-ink" aria-label="Ce que fait la copie">
        <div className="wrap columns">
          <div>
            <h2 className="h3">Ce que la copie garde</h2>
            <ul className="bullets">
              <li>Votre copyright et votre nom d'auteur</li>
              <li>{nb("Les réglages de l'appareil : objectif, ouverture, ISO")}</li>
              <li>Le profil de couleur et l'orientation</li>
              <li>L'image, sans recompression</li>
            </ul>
          </div>
          <div>
            <h2 className="h3">Ce qu'elle perd</h2>
            <ul className="bullets">
              <li>Les Content Credentials (C2PA)</li>
              <li>Les mentions d'IA de l'IPTC</li>
              <li>L'historique de retouche</li>
              <li>{nb("Si vous le demandez : toutes les autres métadonnées")}</li>
            </ul>
          </div>
          <div>
            <h2 className="h3">Ce que provenote ne fait pas</h2>
            <p>
              {nb(
                "Il retire une mention, pas une retouche. Il ne touche pas aux filigranes invisibles inscrits dans les pixels (SynthID, TrustMark). Si une image a vraiment été générée, il vous le dit, et le dire reste votre choix.",
              )}
            </p>
          </div>
        </div>
      </section>

      <section id="questions" className="wrap narrow" aria-labelledby="questions-titre">
        <h2 id="questions-titre" className="h2">Questions</h2>
        <Accordion allowsMultipleExpanded className="faq">
          {FAQ.map((f, i) => (
            <Accordion.Item key={f.q} id={`q${i}`}>
              <Accordion.Heading>
                <Accordion.Trigger className="faq-q">
                  {f.q}
                  <Accordion.Indicator />
                </Accordion.Trigger>
              </Accordion.Heading>
              <Accordion.Panel>
                <Accordion.Body className="faq-a">
                  {f.a}
                </Accordion.Body>
              </Accordion.Panel>
            </Accordion.Item>
          ))}
        </Accordion>
      </section>
    </>
  );
}
