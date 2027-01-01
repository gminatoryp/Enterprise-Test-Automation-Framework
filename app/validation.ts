import { z } from 'zod';

const requiredText = (label: string, max = 50) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be ${max} characters or fewer`);

const username = requiredText('Username', 40).regex(
  /^[a-zA-Z0-9._-]*$/,
  'Username can only contain letters, numbers, dots, dashes and underscores',
);
const email = requiredText('Email', 100).pipe(z.email('Enter a valid email address'));
const password = z
  .string({ error: 'Password is required' })
  .min(1, 'Password is required')
  .refine((value) => value === '' || (/^.{10,}$/.test(value) && /\d/.test(value)), {
    error: 'Password must be at least 10 characters and include a number',
  });
const role = z.enum(['admin', 'user'], { error: 'Role must be admin or user' });
const status = z.enum(['active', 'inactive'], { error: 'Status must be active or inactive' });

const profileFields = {
  firstName: requiredText('First name'),
  lastName: requiredText('Last name'),
  email,
  department: requiredText('Department'),
};

// strictObject rejects unknown fields, so a caller cannot slip in `role` when registering.
export const loginSchema = z.strictObject({
  username: requiredText('Username'),
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required'),
});
export const registerSchema = z.strictObject({ username, password, ...profileFields });
export const createUserSchema = z.strictObject({
  username,
  password,
  ...profileFields,
  role,
  status,
});
export const updateUserSchema = z
  .strictObject({ ...profileFields, role, status })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, 'Provide at least one field to update');

export const userIdSchema = z
  .string()
  .regex(/^[1-9]\d{0,14}$/, 'User ID must be a positive whole number')
  .transform(Number);

export const listQuerySchema = z.object({
  search: z.string().trim().default(''),
  role: role.optional(),
  status: status.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});
