import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { z } from 'zod';
import { Store, type User } from './store';
import {
  createUserSchema,
  listQuerySchema,
  loginSchema,
  registerSchema,
  updateUserSchema,
  userIdSchema,
} from './validation';

const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_COOKIE = 'session';

interface FieldError {
  field: string;
  message: string;
}

/** Thrown by any route; the error handler at the bottom turns it into a JSON response. */
class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: FieldError[] = [],
  ) {
    super(message);
  }
}

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const details = result.error.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }));
  throw new HttpError(400, 'VALIDATION_ERROR', 'The request contains invalid data', details);
}

/** API clients send a bearer token; the browser sends the same token in an HttpOnly cookie. */
function readToken(req: Request): string {
  const bearer = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
  const cookie = new RegExp(`(?:^|; )${SESSION_COOKIE}=([^;]+)`).exec(
    req.headers.cookie ?? '',
  )?.[1];
  return bearer ?? cookie ?? '';
}

export function createApp(store: Store) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Content-Security-Policy', "default-src 'self'");
    next();
  });
  app.use(express.json({ limit: '20kb' }));

  const requireUser = (req: Request): User => {
    const user = store.userForToken(readToken(req));
    if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue');
    return user;
  };

  const requireAdmin = (req: Request): User => {
    const user = requireUser(req);
    if (user.role !== 'admin') {
      throw new HttpError(403, 'FORBIDDEN', 'Administrator access is required');
    }
    return user;
  };

  const requireTarget = (req: Request): User => {
    const user = store.findUser(parse(userIdSchema, req.params.id));
    if (!user) throw new HttpError(404, 'USER_NOT_FOUND', 'User not found');
    return user;
  };

  const rejectConflicts = (input: { username?: string; email?: string }, ignoreId?: number) => {
    const field = store.findConflict(input, ignoreId);
    if (!field) return;
    const message = `That ${field} is already in use`;
    throw new HttpError(409, 'DUPLICATE_USER', message, [{ field, message }]);
  };

  // ---------- Authentication API ----------

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/auth/login', (req, res) => {
    const { username, password } = parse(loginSchema, req.body ?? {});
    const user = store.verifyPassword(username, password);
    // One message for both causes, so the API does not reveal which usernames exist.
    if (!user) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Incorrect username or password');
    if (user.status === 'inactive') {
      throw new HttpError(403, 'ACCOUNT_INACTIVE', 'This account is inactive');
    }
    const token = store.startSession(user.id);
    res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'strict' });
    res.set('Cache-Control', 'no-store').json({ token, user });
  });

  app.post('/api/auth/logout', (req, res) => {
    requireUser(req);
    store.endSession(readToken(req));
    res.clearCookie(SESSION_COOKIE).status(204).end();
  });

  app.post('/api/auth/register', (req, res) => {
    const input = parse(registerSchema, req.body ?? {});
    rejectConflicts(input);
    const user = store.addUser({ ...input, role: 'user', status: 'active' });
    store.recordAudit(user.username, 'registered', user.username);
    res.status(201).location(`/api/users/${user.id}`).json(user);
  });

  app.get('/api/auth/me', (req, res) => {
    res.json(requireUser(req));
  });

  // ---------- Users API ----------

  app.get('/api/users', (req, res) => {
    requireUser(req);
    const { search, role, status, page, pageSize } = parse(listQuerySchema, req.query);
    const term = search.toLowerCase();
    const matches = store
      .allUsers()
      .filter((u) => !role || u.role === role)
      .filter((u) => !status || u.status === status)
      .filter((u) =>
        `${u.username} ${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(term),
      )
      .sort((a, b) => a.id - b.id);
    const start = (page - 1) * pageSize;
    const data = matches.slice(start, start + pageSize);
    res.json({ data, page, pageSize, total: matches.length });
  });

  app.get('/api/users/:id', (req, res) => {
    requireUser(req);
    res.json(requireTarget(req));
  });

  app.post('/api/users', (req, res) => {
    const actor = requireAdmin(req);
    const input = parse(createUserSchema, req.body ?? {});
    rejectConflicts(input);
    const user = store.addUser(input);
    store.recordAudit(actor.username, 'created', user.username);
    res.status(201).location(`/api/users/${user.id}`).json(user);
  });

  app.patch('/api/users/:id', (req, res) => {
    const actor = requireUser(req);
    const isAdmin = actor.role === 'admin';
    if (!isAdmin && String(actor.id) !== req.params.id) {
      throw new HttpError(403, 'FORBIDDEN', 'You can only update your own profile');
    }
    const target = requireTarget(req);
    const changes = parse(updateUserSchema, req.body ?? {});
    if (!isAdmin && (changes.role !== undefined || changes.status !== undefined)) {
      throw new HttpError(403, 'FORBIDDEN', 'Only an administrator can change role or status');
    }
    if (actor.id === target.id && (changes.role === 'user' || changes.status === 'inactive')) {
      throw new HttpError(409, 'SELF_LOCKOUT', 'You cannot remove your own access');
    }
    rejectConflicts(changes, target.id);
    const user = store.updateUser(target.id, changes);
    store.recordAudit(actor.username, 'updated', user.username);
    res.json(user);
  });

  app.delete('/api/users/:id', (req, res) => {
    const actor = requireAdmin(req);
    const target = requireTarget(req);
    if (actor.id === target.id) {
      throw new HttpError(409, 'SELF_LOCKOUT', 'You cannot delete your own account');
    }
    store.deleteUser(target.id);
    store.recordAudit(actor.username, 'deleted', target.username);
    res.status(204).end();
  });

  // ---------- Administration API ----------

  app.get('/api/admin/summary', (req, res) => {
    requireAdmin(req);
    const users = store.allUsers();
    res.json({
      total: users.length,
      active: users.filter((u) => u.status === 'active').length,
      inactive: users.filter((u) => u.status === 'inactive').length,
      administrators: users.filter((u) => u.role === 'admin').length,
    });
  });

  app.get('/api/admin/audit-log', (req, res) => {
    requireAdmin(req);
    res.json({ data: store.auditLog() });
  });

  app.use('/api', () => {
    throw new HttpError(404, 'NOT_FOUND', 'No such API endpoint');
  });

  // ---------- Web pages ----------

  const page = (name: string) => path.join(PUBLIC_DIR, `${name}.html`);

  app.get('/', (_req, res) => res.redirect('/dashboard'));
  app.get('/login', (_req, res) => res.sendFile(page('login')));
  app.get('/register', (_req, res) => res.sendFile(page('register')));

  const protectedPage =
    (name: string, adminOnly = false) =>
    (req: Request, res: Response) => {
      const user = store.userForToken(readToken(req));
      if (!user) return res.redirect('/login');
      if (adminOnly && user.role !== 'admin') return res.status(403).sendFile(page('forbidden'));
      return res.sendFile(page(name));
    };
  app.get('/dashboard', protectedPage('dashboard'));
  app.get('/users', protectedPage('users'));
  app.get(['/profile', '/profile/:id'], protectedPage('profile'));
  app.get('/admin', protectedPage('admin', true));
  app.use('/assets', express.static(PUBLIC_DIR, { index: false }));

  // ---------- Error handling ----------

  // Express recognizes an error handler by its four parameters.
  app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(error);
    let known: HttpError;
    if (error instanceof HttpError) {
      known = error;
    } else if (error instanceof SyntaxError && 'body' in error) {
      known = new HttpError(400, 'MALFORMED_JSON', 'The request body is not valid JSON');
    } else {
      console.error(error);
      known = new HttpError(500, 'INTERNAL_ERROR', 'Something went wrong');
    }
    if (known.status === 401) res.set('WWW-Authenticate', 'Bearer');
    const { code, message, details } = known;
    res.status(known.status).json({ error: { code, message, details } });
  });

  return app;
}
