import { audit, clean, type CleanMode } from "@provenote/core";

export type WorkerRequest =
  | { id: number; op: "audit"; bytes: Uint8Array; removeSoftware: boolean }
  | { id: number; op: "clean"; bytes: Uint8Array; mode: CleanMode; removeSoftware: boolean };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  try {
    const result =
      request.op === "audit"
        ? audit(request.bytes, { removeSoftware: request.removeSoftware })
        : clean(request.bytes, request.mode, { removeSoftware: request.removeSoftware });
    const transfer = "bytes" in result ? [result.bytes.buffer as ArrayBuffer] : [];
    self.postMessage({ id: request.id, ok: true, result }, { transfer });
  } catch (error) {
    self.postMessage({ id: request.id, ok: false, error: error instanceof Error ? error.message : String(error) });
  }
};
