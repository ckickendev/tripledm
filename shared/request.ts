// Shared by the form, the API and the runner.
export const MIN_DESCRIPTION = 15;
export const MAX_DESCRIPTION = 600;

export const STEPS = {
  brief: "Turning the description into a plan",
  research: "Reading sources",
  build: "Building the model",
  check: "Testing the model in a browser",
  save: "Saving the model",
} as const;
export type Step = keyof typeof STEPS;
export const isStep = (v: unknown): v is Step => typeof v === "string" && Object.hasOwn(STEPS, v);

export type RequestStatus = "waiting" | "approved" | "running" | "done" | "failed" | "rejected";
export type ModelRequest = {
  id: number; by: string; description: string; status: RequestStatus; step: string; message: string;
  brief: string; costUsd: number | null; submissionId: number | null; createdAt: string;
};
/** What the runner receives. */
export type Job = { id: number; attempt: number; description: string; by: string };
