import type { APIRequestContext } from '@playwright/test';
import { endpoints } from '../endpoints/endpoints';

export interface UserQuery {
  search?: string;
  role?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

export class UsersClient {
  constructor(private readonly request: APIRequestContext) {}

  list(query: UserQuery = {}) {
    return this.request.get(endpoints.users, { params: { ...query } });
  }

  get(id: number | string) {
    return this.request.get(endpoints.user(id));
  }

  create(user: object) {
    return this.request.post(endpoints.users, { data: user });
  }

  update(id: number | string, changes: object) {
    return this.request.patch(endpoints.user(id), { data: changes });
  }

  delete(id: number | string) {
    return this.request.delete(endpoints.user(id));
  }
}
