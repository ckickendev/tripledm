import { useCallback, useEffect, useState } from "react";
import type { Model } from "../shared/model.ts";

export type Me = { user: { id: string; name: string; admin: boolean } | null; github: boolean; dev: boolean };
export type Guesses = { yes: number; no: number };
export type Submission = {
  id: number; by: string; status: "pending" | "approved" | "rejected"; message: string; createdAt: string; model: Model;
};

export async function api<T>(path: string, options: { method?: string; json?: unknown; form?: FormData } = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: options.method ?? (options.json || options.form ? "POST" : "GET"),
    headers: options.json ? { "content-type": "application/json" } : undefined,
    body: options.json ? JSON.stringify(options.json) : options.form,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new Error(data?.error ?? "The server did not answer. Try again.");
  return data as T;
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");

/** Loads data from the API. Pass null to wait. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!path) return;
    let active = true;
    setError("");
    api<T>(path).then((d) => active && setData(d), (e) => active && setError(messageOf(e)));
    return () => { active = false; };
  }, [path, round]);
  return { data, error, reload: useCallback(() => setRound((n) => n + 1), []) };
}
