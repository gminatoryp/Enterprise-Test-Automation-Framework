import { expect, type APIResponse } from '@playwright/test';
import { z } from 'zod';
import { logger } from '../utils/logger';
import { errorSchema, type ApiError } from './schemas';

/**
 * Checks status, content type and schema, then returns the typed body.
 * A passing status code alone says little: a 200 with the wrong body is still a bug.
 */
export async function expectBody<T>(
  response: APIResponse,
  status: number,
  schema: z.ZodType<T>,
): Promise<T> {
  const text = await response.text();
  logger.debug(`${response.status()} ${response.url()}`);
  expect(response.status(), `Unexpected status from ${response.url()}. Body: ${text}`).toBe(status);
  expect(response.headers()['content-type']).toContain('application/json');

  const result = schema.safeParse(JSON.parse(text));
  const problems = result.success ? '' : z.prettifyError(result.error);
  expect(problems, `Response from ${response.url()} does not match the contract`).toBe('');
  return result.data as T;
}

/** Checks that a request failed for the expected reason, not merely that it failed. */
export async function expectError(
  response: APIResponse,
  status: number,
  code: string,
): Promise<ApiError> {
  const { error } = await expectBody(response, status, errorSchema);
  expect(error.code).toBe(code);
  return error;
}
