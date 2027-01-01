import { request, type APIRequestContext } from '@playwright/test';
import { environment } from '../../utils/environment';
import { logger } from '../../utils/logger';
import { expectBody } from '../assertions';
import { loginSchema, type Credentials } from '../schemas';
import { AdminClient } from './AdminClient';
import { AuthClient } from './AuthClient';
import { UsersClient } from './UsersClient';

/** One caller's view of the API: every client, sharing one identity. */
export class ApiSession {
  readonly auth: AuthClient;
  readonly users: UsersClient;
  readonly admin: AdminClient;

  private constructor(readonly request: APIRequestContext) {
    this.auth = new AuthClient(request);
    this.users = new UsersClient(request);
    this.admin = new AdminClient(request);
  }

  /** A caller who has not signed in, or who sends the given Authorization header. */
  static async open(authorization?: string): Promise<ApiSession> {
    const context = await request.newContext({
      baseURL: environment.baseUrl,
      extraHTTPHeaders: authorization ? { Authorization: authorization } : {},
    });
    return new ApiSession(context);
  }

  static async signIn(credentials: Credentials): Promise<ApiSession> {
    const anonymous = await ApiSession.open();
    try {
      const response = await anonymous.auth.login({
        username: credentials.username,
        password: credentials.password,
      });
      const { token } = await expectBody(response, 200, loginSchema);
      logger.debug(`Signed in to the API as ${credentials.username}`);
      return await ApiSession.open(`Bearer ${token}`);
    } finally {
      await anonymous.dispose();
    }
  }

  async dispose(): Promise<void> {
    await this.request.dispose();
  }
}
