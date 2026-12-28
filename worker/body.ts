import type { Context } from "hono";
import type { AppEnv } from "./env.ts";

/** Reads a JSON body. Anything that is not an object, such as null, becomes {}, so the route can answer 400. */
export async function readJson(c: Context<AppEnv>): Promise<Record<string, unknown>> {
  const body: unknown = await c.req.json().catch(() => null);
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
}
