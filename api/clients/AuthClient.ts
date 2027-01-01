import type { APIRequestContext } from '@playwright/test';
import { endpoints } from '../endpoints/endpoints';

/**
 * Clients send requests and return the raw response. They never assert, so the
 * same client serves tests that expect success and tests that expect failure.
 * Payloads are `object`, not a strict type, so negative tests can send bad data.
 */
export class AuthClient {
  constructor(private readonly request: APIRequestContext) {}

  login(credentials: object) {
    return this.request.post(endpoints.login, { data: credentials });
  }

  logout() {
    return this.request.post(endpoints.logout);
  }

  register(details: object) {
    return this.request.post(endpoints.register, { data: details });
  }

  me() {
    return this.request.get(endpoints.me);
  }
}
