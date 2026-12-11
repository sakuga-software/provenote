import Uppy from "@uppy/core";
import DropTarget from "@uppy/drop-target";

/** Types that the core reads. Some browsers give HEIC files no MIME type, so the extensions are also listed. */
const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", ".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"];

export const ACCEPT = ALLOWED.join(",");

export interface IntakeHandlers {
  onFiles: (files: File[]) => void;
  onRejected: (names: string[]) => void;
  onDragging: (dragging: boolean) => void;
}

/**
 * Takes files from a drop (folders included, read recursively), the file input and the clipboard.
 * Uppy only collects the files: no upload plugin is installed, so the files never leave the browser.
 */
export function createIntake(target: HTMLElement, { onFiles, onRejected, onDragging }: IntakeHandlers) {
  const uppy = new Uppy({ autoProceed: false, allowMultipleUploadBatches: true, restrictions: { allowedFileTypes: ALLOWED } });
  let leave: ReturnType<typeof setTimeout> | undefined;
  let rejected: string[] = [];

  uppy.use(DropTarget, {
    target,
    onDragOver: () => {
      clearTimeout(leave);
      onDragging(true);
    },
    // dragleave also fires when the pointer moves onto a child element. A short delay ignores those.
    onDragLeave: () => {
      leave = setTimeout(() => onDragging(false), 80);
    },
    onDrop: () => {
      clearTimeout(leave);
      onDragging(false);
    },
  });

  uppy.on("restriction-failed", (file) => {
    if (file?.name) rejected.push(file.name);
    queueMicrotask(() => {
      if (rejected.length) onRejected(rejected);
      rejected = [];
    });
  });

  uppy.on("files-added", (files) => {
    onFiles(files.map((f) => f.data as File));
    // The app keeps its own list. Clear Uppy so that the same file can come in again.
    setTimeout(() => uppy.clear());
  });

  const add = (files: File[]) => {
    try {
      uppy.addFiles(files.map((file) => ({ source: "input", name: file.name, type: file.type, data: file })));
    } catch {
      // Uppy already reported the restriction failure.
    }
  };

  return { add, destroy: () => uppy.destroy() };
}
