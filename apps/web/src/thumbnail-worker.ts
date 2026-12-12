/** Twice the largest thumbnail box of the page, for screens with a pixel ratio of 2. */
const BOX = { width: 264, height: 176 };

self.onmessage = async (event: MessageEvent<{ id: number; blob: Blob }>) => {
  const { id, blob } = event.data;
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, Math.max(BOX.width / bitmap.width, BOX.height / bitmap.height));
    const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    self.postMessage({ id, blob: await canvas.convertToBlob({ type: "image/jpeg", quality: 0.82 }) });
  } catch {
    self.postMessage({ id, blob: null });
  }
};
