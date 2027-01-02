import { z } from 'zod';

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message || 'Invalid request';
}

// Shared request validation schemas and policies used by API routes and tests.

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_MIN_LENGTH = 8;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email is too long')
  .refine(v => EMAIL_RE.test(v), 'Enter a valid email address');

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(200, 'Password is too long')
  .refine(v => /[A-Za-z]/.test(v) && /\d/.test(v), 'Password must include at least one letter and one number');

export const signupSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: z
    .string()
    .trim()
    .max(80)
    .refine(v => v.length === 0 || v.length >= 2, 'Name must be at least 2 characters')
    .optional()
    .default(''),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter a valid email and password').max(200),
});

export const restaurantCreateSchema = z.object({
  name: z.string().trim().min(1, 'Restaurant name is required').max(100),
  description: z.string().max(600).optional().nullable(),
  address: z.string().max(200).optional().nullable(),
  city: z.string().max(100).optional().nullable(),
  phone: z.string().max(60).optional().nullable(),
  currency: z.string().max(3).optional().nullable(),
});

const optionalShortString = z.union([z.string(), z.number()]).optional().nullable();

export const orderCreateSchema = z.object({
  restaurant_id: z.string().min(1).max(100),
  order_type: z.enum(['dine_in', 'pickup', 'delivery']).optional().nullable(),
  table_number: optionalShortString,
  room_number: optionalShortString,
  customer_name: optionalShortString,
  customer_phone: optionalShortString,
  customer_email: optionalShortString,
  notes: optionalShortString,
  client_token: z.string().min(8).max(100).optional().nullable(),
  items: z
    .array(
      z.object({
        item_id: z.string().min(1).max(100),
        quantity: z.union([z.number(), z.string()]).optional().nullable(),
        notes: z.string().max(1000).optional().nullable(),
      })
    )
    .min(1)
    .max(100),
});

export const serviceRequestSchema = z.object({
  type: z.enum(['waiter', 'bill']),
  table_number: optionalShortString,
  note: z.string().max(500).optional().nullable(),
});

export const reviewSchema = z.object({
  restaurant_id: z.string().min(1).max(100),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().max(2000).optional().nullable(),
  user_email: z.string().max(200).optional().nullable(),
});

export const rotateRecoverySchema = z.object({}).optional();
