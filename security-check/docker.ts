import { execFile } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Scanner } from './scanners';

export interface ScannerOutput {
  exitCode: number;
  output: string;
}

const timeout = 15 * 60_000;

function docker(args: string[]): Promise<ScannerOutput> {
  return new Promise((resolve, reject) => {
    execFile('docker', args, { timeout, maxBuffer: 512 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (!error) return resolve({ exitCode: 0, output: stdout });
      if (error.killed) return reject(new Error('it took too long'));
      if (typeof error.code !== 'number') return reject(new Error(error.message));
      // 125 is Docker's own failure, such as an image that cannot be downloaded.
      if (error.code === 125)
        return reject(new Error(`Docker: ${stderr.trim().split('\n').at(-1)}`));
      resolve({ exitCode: error.code, output: stdout });
    });
  });
}

export async function isDockerRunning(): Promise<boolean> {
  return docker(['info']).then(
    ({ exitCode }) => exitCode === 0,
    () => false,
  );
}

export async function runInDocker({ args, outputFile }: Scanner): Promise<ScannerOutput> {
  if (!outputFile) return docker(['run', '--rm', ...args]);

  const folder = mkdtempSync(join(tmpdir(), 'security-check-'));
  try {
    // The scanner runs as a different user inside the container.
    chmodSync(folder, 0o777);
    const mount = `--mount=type=bind,source=${folder},target=/zap/wrk`;
    const { exitCode } = await docker(['run', '--rm', mount, ...args]);
    const output = exitCode === 0 ? readFileSync(join(folder, outputFile), 'utf8') : '';
    return { exitCode, output };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
