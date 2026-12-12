const LIGHT_FILE_BYTES = 1_500_000;

const worker = new Worker(new URL("./thumbnail-worker.ts", import.meta.url), { type: "module" });
const pending = new Map<number, (blob: Blob | null) => void>();
let nextId = 1;
let queue: Promise<unknown> = Promise.resolve();

worker.onmessage = (event: MessageEvent<{ id: number; blob: Blob | null }>) => {
  pending.get(event.data.id)?.(event.data.blob);
  pending.delete(event.data.id);
};

function shrink(blob: Blob): Promise<Blob | null> {
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    worker.postMessage({ id, blob });
  });
}

/**
 * Returns an object URL to show the image in a thumbnail.
 * A heavy file gets a small JPEG copy. The worker decodes one file at a time, to limit the memory.
 * If the browser cannot decode the file, the URL points to the file itself.
 */
export function previewUrl(file: Blob): Promise<string> {
  if (file.size <= LIGHT_FILE_BYTES) return Promise.resolve(URL.createObjectURL(file));
  const task = queue.then(() => shrink(file)).then((small) => URL.createObjectURL(small ?? file));
  queue = task.catch(() => undefined);
  return task;
}
