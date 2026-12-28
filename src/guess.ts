import { api, type Guesses } from "./api.ts";

export type Guess = "yes" | "no";
const key = (slug: string) => `guess:${slug}`;

export function readGuess(slug: string): Guess | null {
  try {
    const v = localStorage.getItem(key(slug));
    return v === "yes" || v === "no" ? v : null;
  } catch { return null; }
}

/** Remembers the guess in this browser. Only the first one is sent, so changing your mind does not count twice. */
export function saveGuess(slug: string, guess: Guess) {
  const first = !readGuess(slug);
  try { localStorage.setItem(key(slug), guess); } catch { /* private mode */ }
  if (first) api<Guesses>(`/guesses/${slug}`, { json: { guess } }).catch(() => {});
}
