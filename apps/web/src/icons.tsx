import addCircle from "@iconify-icons/solar/add-circle-linear";
import chevron from "@iconify-icons/solar/alt-arrow-down-linear";
import broom from "@iconify-icons/solar/broom-bold";
import checkCircle from "@iconify-icons/solar/check-circle-bold";
import closeCircle from "@iconify-icons/solar/close-circle-bold";
import copy from "@iconify-icons/solar/copy-linear";
import dangerCircle from "@iconify-icons/solar/danger-circle-bold";
import dangerTriangle from "@iconify-icons/solar/danger-triangle-bold";
import download from "@iconify-icons/solar/download-minimalistic-bold";
import eraser from "@iconify-icons/solar/eraser-bold";
import folder from "@iconify-icons/solar/folder-with-files-bold";
import galleryAdd from "@iconify-icons/solar/gallery-add-bold";
import info from "@iconify-icons/solar/info-circle-linear";
import magicStick from "@iconify-icons/solar/magic-stick-3-bold";
import { Icon, type IconifyIcon } from "@iconify/react";
import type { Tone } from "./text";

const make = (data: IconifyIcon, size = 18) => ({ className }: { className?: string }) => (
  <Icon icon={data} width={size} height={size} aria-hidden="true" className={className} />
);

export const AddIcon = make(addCircle);
export const BroomIcon = make(broom, 20);
export const CopyIcon = make(copy);
export const DangerIcon = make(dangerTriangle, 16);
export const DownloadIcon = make(download);
export const EraserIcon = make(eraser, 24);
export const FolderIcon = make(folder, 20);
export const GalleryIcon = make(galleryAdd, 32);
export const InfoIcon = make(info, 20);
export const MagicIcon = make(magicStick, 24);
export const OkIcon = make(checkCircle, 16);

export const Chevron = ({ open }: { open: boolean }) => (
  <Icon icon={chevron} width={18} height={18} aria-hidden="true" className={`chevron${open ? " chevron-open" : ""}`} />
);

const MARK = { danger: closeCircle, ok: checkCircle, warn: dangerCircle, info: checkCircle } as const;

/** A cross for "triggers the label", a check for "no effect", a warning for "edit history". */
export const Mark = ({ tone, size = 22 }: { tone: Tone; size?: number }) => (
  <Icon icon={MARK[tone]} width={size} height={size} aria-hidden="true" className={`mark mark-${tone}`} />
);

export const Logo = ({ size = 32 }: { size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 64 64" className="logo">
    <rect x="2" y="2" width="60" height="60" rx="13" fill="#ffc83d" stroke="#1b1a17" strokeWidth="3" />
    <circle cx="22" cy="25" r="10" fill="#ffffff" stroke="#1b1a17" strokeWidth="3" />
    <circle cx="25.5" cy="27.5" r="4.2" fill="#1b1a17" />
    <circle cx="45" cy="21" r="6" fill="#ffffff" stroke="#1b1a17" strokeWidth="3" />
    <circle cx="43" cy="20" r="2.6" fill="#1b1a17" />
    <path d="M31 44.5c1 7 4 10.5 8 9.5s4.5-5 2.5-11.5" fill="#ff5a36" stroke="#1b1a17" strokeWidth="3" strokeLinejoin="round" />
    <path d="M15 39c7 9 21 10 34-3" fill="none" stroke="#1b1a17" strokeWidth="3.5" strokeLinecap="round" />
  </svg>
);
