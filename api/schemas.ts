import { z } from 'zod';

/**
 * The API contract as the tests understand it. Written separately from the app's
 * own validation on purpose: if both shared code, a mistake there would go unseen.
 *
 * strictObject fails on unexpected fields, which would catch a leaked password hash.
 */
export const userSchema = z.strictObject({
  id: z.number().int().positive(),
  username: z.string().min(1),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.email(),
  department: z.string().min(1),
  role: z.enum(['admin', 'user']),
  status: z.enum(['active', 'inactive']),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const userListSchema = z.strictObject({
  data: z.array(userSchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
});

export const loginSchema = z.strictObject({ token: z.string().min(32), user: userSchema });

export const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
    message: z.string().min(1),
    details: z.array(z.strictObject({ field: z.string(), message: z.string() })),
  }),
});

export const summarySchema = z.strictObject({
  total: z.number().int(),
  active: z.number().int(),
  inactive: z.number().int(),
  administrators: z.number().int(),
});

export const auditLogSchema = z.strictObject({
  data: z.array(
    z.strictObject({
      at: z.iso.datetime(),
      actor: z.string(),
      action: z.string(),
      target: z.string(),
    }),
  ),
});

export type User = z.infer<typeof userSchema>;
export type ApiError = z.infer<typeof errorSchema>['error'];
export type Credentials = { username: string; password: string };
export type NewUser = Omit<User, 'id' | 'createdAt' | 'updatedAt'> & { password: string };
export type RegistrationDetails = Omit<NewUser, 'role' | 'status'>;
