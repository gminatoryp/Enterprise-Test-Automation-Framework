const LEVELS = ['debug', 'info', 'warn', 'error'] as const;
type Level = (typeof LEVELS)[number];

const threshold = Math.max(0, LEVELS.indexOf((process.env.LOG_LEVEL ?? 'info') as Level));

function write(level: Level, message: string): void {
  if (LEVELS.indexOf(level) < threshold) return;
  console.log(`${new Date().toISOString()} ${level.toUpperCase()} ${message}`);
}

/** Never pass request bodies or tokens to the logger: CI logs are widely readable. */
export const logger = {
  debug: (message: string) => write('debug', message),
  info: (message: string) => write('info', message),
  warn: (message: string) => write('warn', message),
  error: (message: string) => write('error', message),
};
