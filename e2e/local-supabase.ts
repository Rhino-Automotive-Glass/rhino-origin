import { execFileSync } from "node:child_process";

/** The local Supabase's `supabase status -o env` values. */
function status(): Record<string, string> {
  let raw: string;
  try {
    raw = execFileSync("supabase", ["status", "-o", "env"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    throw new Error("Local Supabase is not running. Start it with `npm run e2e:db` (needs Docker).");
  }
  return Object.fromEntries(
    raw
      .split("\n")
      .map((line) => line.match(/^([A-Z_]+)="(.*)"$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => [m[1], m[2]]),
  );
}

const LOCAL = /^(https?|postgresql):\/\/([^@/]*@)?(127\.0\.0\.1|localhost):/;

/** Env for the app under test. Refuses anything that is not localhost. */
export function localSupabaseEnv(): Record<string, string> {
  const vars = status();
  if (!LOCAL.test(vars.API_URL ?? "")) {
    throw new Error(`Refusing to run e2e tests against non-local Supabase: ${vars.API_URL}`);
  }
  return {
    NEXT_PUBLIC_SUPABASE_URL: vars.API_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: vars.ANON_KEY,
  };
}

/** Runs SQL on the local database as postgres; returns psql's unaligned output. */
export function sql(query: string): string {
  const url = status().DB_URL ?? "";
  if (!LOCAL.test(url)) {
    throw new Error("Refusing to run SQL against a non-local database");
  }
  return execFileSync("psql", [url, "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-c", query], {
    encoding: "utf8",
  }).trim();
}
