import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { ServerEnv } from '@mulligan/schemas';

/** Thrown at boot when the environment does not satisfy `ServerEnv`. Values are never echoed. */
export class InvalidEnvError extends Error {
  constructor(readonly problems: string[]) {
    super(
      `Invalid server environment:\n${problems.map((p) => `  - ${p}`).join('\n')}`,
    );
    this.name = 'InvalidEnvError';
  }
}

/** Loads `.env` from the working directory into process.env when the file exists. */
export function loadDotEnv(path = resolve(process.cwd(), '.env')): void {
  if (existsSync(path)) process.loadEnvFile(path);
}

/**
 * Parses the environment with the shared schema. Empty strings count as unset, so a copied
 * `.env.example` with blank optional keys falls back to the schema defaults.
 */
export function parseServerEnv(env: NodeJS.ProcessEnv): ServerEnv {
  const cleaned = Object.fromEntries(
    Object.entries(env).filter(
      ([, value]) => value !== undefined && value.trim() !== '',
    ),
  );
  const result = ServerEnv.safeParse(cleaned);
  if (!result.success) {
    throw new InvalidEnvError(
      result.error.issues.map(
        (issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`,
      ),
    );
  }
  return result.data;
}
