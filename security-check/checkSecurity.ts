import { groupProblems, type Finding } from '../site-check/findings';
import { runInDocker, type ScannerOutput } from './docker';
import type { Reading, Scanner } from './scanners';

export interface SecurityResult {
  target: string;
  startedAt: Date;
  seconds: number;
  scanners: Pick<Scanner, 'name' | 'looksFor'>[];
  findings: Finding[];
  /** Things the scanners could not decide, including any scanner that did not finish. */
  unchecked: string[];
  /** Names of the scanners that did not finish. */
  failed: string[];
}

export async function checkSecurity(
  scanners: Scanner[],
  target: string,
  log: (message: string) => void,
  run: (scanner: Scanner) => Promise<ScannerOutput> = runInDocker,
): Promise<SecurityResult> {
  const startedAt = new Date();
  const failed: string[] = [];

  const readings = await Promise.all(
    scanners.map(async (scanner): Promise<Reading> => {
      try {
        const { output, exitCode } = await run(scanner);
        const reading = scanner.read(output, exitCode);
        log(`${scanner.name} finished`);
        return reading;
      } catch (error) {
        // Parser messages can quote the output, which may hold a secret, so they are not repeated.
        const isUnreadable =
          error instanceof SyntaxError || (error instanceof Error && error.name === 'ZodError');
        const reason = isUnreadable ? 'its result could not be read' : (error as Error).message;
        failed.push(scanner.name);
        log(`${scanner.name} did not finish: ${reason}`);
        return { problems: [], unchecked: [`${scanner.name} did not finish: ${reason}`] };
      }
    }),
  );

  return {
    target,
    startedAt,
    seconds: (Date.now() - startedAt.getTime()) / 1000,
    scanners,
    findings: groupProblems(readings.flatMap((r) => r.problems)),
    unchecked: readings.flatMap((r) => r.unchecked),
    failed,
  };
}
