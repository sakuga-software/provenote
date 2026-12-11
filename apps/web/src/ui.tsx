import { Checkbox, Label } from "@heroui/react";
import type { ReactNode } from "react";
import { DangerIcon, OkIcon } from "./icons";
import { nb, type Tone } from "./text";

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`pill pill-${tone}`}>
      {tone === "danger" && <DangerIcon />}
      {tone === "ok" && <OkIcon />}
      {children}
    </span>
  );
}

export function Sticker({ peeled = false, className = "" }: { peeled?: boolean; className?: string }) {
  return (
    <span className={`sticker${peeled ? " sticker-peeled" : ""} ${className}`} aria-hidden="true">
      Info IA
    </span>
  );
}

export function CheckField({ isSelected, onChange, label, children }: { isSelected: boolean; onChange: (value: boolean) => void; label?: string; children?: ReactNode }) {
  return (
    <Checkbox isSelected={isSelected} onChange={onChange} aria-label={label} className="check">
      <Checkbox.Content>
        <Checkbox.Control>
          <Checkbox.Indicator />
        </Checkbox.Control>
        {children && <Label className="check-label">{children}</Label>}
      </Checkbox.Content>
    </Checkbox>
  );
}

export function Notice() {
  return (
    <p className="notice">
      <span>
        <strong>Avant de publier.</strong>{" "}
        {nb(
          "Le nettoyage ne retire pas les filigranes invisibles inscrits dans les pixels (SynthID, TrustMark). Instagram peut aussi analyser l'image elle-même : la disparition de l'étiquette n'est pas garantie. Si l'image contient une vraie retouche générative, le dire reste votre choix et votre responsabilité.",
        )}
      </span>
    </p>
  );
}
