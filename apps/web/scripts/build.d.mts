export function parseEnvFile(content?: string): Record<string, string>;
export function readEnvLocal(dir?: string): Record<string, string>;
export function resolveLocalEnv(
  env?: Record<string, string | undefined>,
  localEnv?: Record<string, string | undefined>
): Record<string, string>;
export function setupBuildEnv(
  env?: Record<string, string | undefined>,
  localEnv?: Record<string, string | undefined>
): { success: boolean; error?: string };
