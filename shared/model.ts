// The rules for every model. Used by the build, the API and the submission form.

export const LICENSES = ["MIT", "CC-BY-4.0", "CC0-1.0"] as const;
export const MAX_HTML_BYTES = 10_000_000;
export const MAX_GZIP_BYTES = 1_500_000; // one D1 row holds 2 MB at most

export type Source = { title: string; url: string; note: string };

export type ModelInfo = {
  title: string;
  /** A question that can be answered with yes or no. */
  question: string;
  correct: "yes" | "no";
  /** What to do in the model to test the guess. */
  tryIt: string;
  answerTitle: string;
  answer: string[];
  /** What the AI got wrong, and how it was caught. */
  aiMistakes: string[];
  limits: string[];
  sources: Source[];
  author: string;
  authorUrl?: string;
  license: (typeof LICENSES)[number];
  /** Notices for libraries, fonts and tools inside the model file. */
  thirdParty: string;
  /** Who has checked the model, and what is still open. */
  reviewNote: string;
  sections?: { title: string; text: string[] }[];
  chart?: { intro: string; unit: string; goal: number; goalText: string; rows: { label: string; value: number }[] };
  /** Added after # when the model opens. */
  startHash?: string;
  videoUrl?: string;
};

/** A model as the website receives it. */
export type Model = ModelInfo & { slug: string; file: string; poster: string | null; card: string | null };

export const isHttpUrl = (value: unknown): value is string => {
  if (typeof value !== "string" || value.length > 500) return false;
  try {
    return ["https:", "http:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

export const isHtmlPage = (html: string | null) =>
  Boolean(html && /^\uFEFF?\s*(<!--[\s\S]*?-->\s*)*<(!doctype html|html)/i.test(html));

const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;

/** Returns the problems found. An empty list means the model follows the rules. */
export function validateModel(input: unknown): string[] {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return ["model information is missing"];
  const m = input as Record<string, unknown>;
  const errors: string[] = [];

  const texts = { title: 80, question: 160, tryIt: 300, answerTitle: 160, author: 80, thirdParty: 4000, reviewNote: 1000 };
  for (const [key, max] of Object.entries(texts)) {
    if (!isText(m[key], max)) errors.push(`${key} is required (${max} characters at most)`);
  }
  for (const key of ["answer", "aiMistakes", "limits"]) {
    const list = m[key];
    if (!Array.isArray(list) || !list.length || list.length > 12 || !list.every((x) => isText(x, 1000))) {
      errors.push(`${key} needs 1 to 12 entries`);
    }
  }
  if (m.correct !== "yes" && m.correct !== "no") errors.push("correct must be yes or no");
  if (!LICENSES.includes(m.license as never)) errors.push(`license must be one of ${LICENSES.join(", ")}`);
  const sources = m.sources;
  if (
    !Array.isArray(sources) || !sources.length || sources.length > 12 ||
    !sources.every((s) => s && isText(s.title, 200) && isText(s.note, 300) && isHttpUrl(s.url))
  ) {
    errors.push("sources needs 1 to 12 entries, each with a title, a web address and what it was used for");
  }
  for (const key of ["authorUrl", "videoUrl"]) {
    if (m[key] !== undefined && !isHttpUrl(m[key])) errors.push(`${key} must be a web address`);
  }
  return errors;
}

/** Keeps only the fields the website form may set, so a submission cannot add others. */
export function pickSubmission(m: ModelInfo): ModelInfo {
  return {
    title: m.title, question: m.question, correct: m.correct, tryIt: m.tryIt, answerTitle: m.answerTitle,
    answer: m.answer, aiMistakes: m.aiMistakes, limits: m.limits,
    sources: m.sources.map(({ title, url, note }) => ({ title, url, note })),
    author: m.author, ...(m.authorUrl ? { authorUrl: m.authorUrl } : {}),
    license: m.license, thirdParty: m.thirdParty, reviewNote: m.reviewNote,
  };
}
