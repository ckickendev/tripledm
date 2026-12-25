import type { D1Database, RateLimit } from "@cloudflare/workers-types";

export type User = { id: string; name: string; admin: boolean };
export type AppEnv = {
  Bindings: {
    DB: D1Database;
    GUESS_LIMIT: RateLimit;
    WRITE_LIMIT: RateLimit;
    ADMIN_IDS?: string;
    GITHUB_CLIENT_ID?: string;
    GITHUB_CLIENT_SECRET?: string;
    DEV_LOGIN?: string;
    RUNNER_TOKEN?: string;
  };
  Variables: { user: User | null };
};
