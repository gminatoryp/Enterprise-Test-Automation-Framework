import type { APIRequestContext } from '@playwright/test';
import { endpoints } from '../endpoints/endpoints';

export class AdminClient {
  constructor(private readonly request: APIRequestContext) {}

  summary() {
    return this.request.get(endpoints.adminSummary);
  }

  auditLog() {
    return this.request.get(endpoints.auditLog);
  }
}
