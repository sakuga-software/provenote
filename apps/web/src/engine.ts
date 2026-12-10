import type { AuditReport, CleanMode, CleanResult } from "@provenote/core";
import type { WorkerRequest } from "./worker";

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void };

const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const pending = new Map<number, Pending>();
let nextId = 1;

worker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>) => {
  const { id, ok, result, error } = event.data;
  const p = pending.get(id);
  pending.delete(id);
  if (ok) p?.resolve(result);
  else p?.reject(new Error(error));
};

type Request = WorkerRequest extends infer R ? (R extends WorkerRequest ? Omit<R, "id"> : never) : never;

function call<T>(request: Request): Promise<T> {
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
    worker.postMessage({ ...request, id });
  });
}

export function auditFile(bytes: Uint8Array, removeSoftware: boolean): Promise<AuditReport> {
  return call({ op: "audit", bytes, removeSoftware });
}

export function cleanFile(bytes: Uint8Array, mode: CleanMode, removeSoftware: boolean): Promise<CleanResult> {
  return call({ op: "clean", bytes, mode, removeSoftware });
}
