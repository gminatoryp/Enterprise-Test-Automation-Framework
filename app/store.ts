import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export type Role = 'admin' | 'user';
export type Status = 'active' | 'inactive';

export interface User {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  department: string;
  role: Role;
  status: Status;
  createdAt: string;
  updatedAt: string;
}

export type NewUser = Omit<User, 'id' | 'createdAt' | 'updatedAt'> & { password: string };
export type UserChanges = Partial<Omit<NewUser, 'username' | 'password'>>;

interface UserRecord {
  user: User;
  salt: Buffer;
  passwordHash: Buffer;
}

export interface AuditEntry {
  at: string;
  actor: string;
  action: string;
  target: string;
}

const SESSION_LIFETIME_MS = 60 * 60 * 1000;
const MAX_AUDIT_ENTRIES = 200;

/** In-memory data store. Restarting the app resets everything. */
export class Store {
  private readonly records = new Map<number, UserRecord>();
  private readonly sessions = new Map<string, { userId: number; expiresAt: number }>();
  private readonly audit: AuditEntry[] = [];
  private nextId = 1;

  allUsers(): User[] {
    return [...this.records.values()].map((record) => record.user);
  }

  findUser(id: number): User | undefined {
    return this.records.get(id)?.user;
  }

  /** Returns the name of the field that is already in use, if any. */
  findConflict(candidate: { username?: string; email?: string }, ignoreId?: number) {
    const same = (a: string, b?: string) => a.toLowerCase() === b?.toLowerCase();
    for (const user of this.allUsers()) {
      if (user.id === ignoreId) continue;
      if (same(user.username, candidate.username)) return 'username';
      if (same(user.email, candidate.email)) return 'email';
    }
    return undefined;
  }

  addUser({ password, ...fields }: NewUser): User {
    const now = new Date().toISOString();
    const user: User = { id: this.nextId++, ...fields, createdAt: now, updatedAt: now };
    const salt = randomBytes(16);
    this.records.set(user.id, { user, salt, passwordHash: scryptSync(password, salt, 32) });
    return user;
  }

  updateUser(id: number, changes: UserChanges): User {
    const record = this.records.get(id);
    if (!record) throw new Error(`User ${id} does not exist`);
    record.user = { ...record.user, ...changes, updatedAt: new Date().toISOString() };
    if (record.user.status === 'inactive') this.endAllSessions(id);
    return record.user;
  }

  deleteUser(id: number): void {
    this.records.delete(id);
    this.endAllSessions(id);
  }

  verifyPassword(username: string, password: string): User | undefined {
    const record = [...this.records.values()].find(
      ({ user }) => user.username.toLowerCase() === username.toLowerCase(),
    );
    if (!record) return undefined;
    const hash = scryptSync(password, record.salt, 32);
    return timingSafeEqual(hash, record.passwordHash) ? record.user : undefined;
  }

  startSession(userId: number): string {
    const token = randomBytes(32).toString('hex');
    this.sessions.set(token, { userId, expiresAt: Date.now() + SESSION_LIFETIME_MS });
    return token;
  }

  userForToken(token: string): User | undefined {
    const session = this.sessions.get(token);
    if (!session || session.expiresAt < Date.now()) return undefined;
    return this.findUser(session.userId);
  }

  endSession(token: string): void {
    this.sessions.delete(token);
  }

  private endAllSessions(userId: number): void {
    for (const [token, session] of this.sessions) {
      if (session.userId === userId) this.sessions.delete(token);
    }
  }

  recordAudit(actor: string, action: string, target: string): void {
    this.audit.unshift({ at: new Date().toISOString(), actor, action, target });
    this.audit.length = Math.min(this.audit.length, MAX_AUDIT_ENTRIES);
  }

  auditLog(): AuditEntry[] {
    return this.audit;
  }
}
