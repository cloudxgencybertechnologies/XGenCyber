import { z } from 'zod';
import { Roles } from '../constants.js';
import {
  createPlainTextSchema,
  EmailSchema,
  InviteTokenSchema,
  LoginPasswordSchema,
  MfaCodeSchema,
  NewPasswordSchema,
  ObjectIdSchema,
} from '../primitives.js';

export const UserRoleSchema = z.enum(Roles);

export const SafeUserSchema = z.strictObject({
  id: ObjectIdSchema,
  email: EmailSchema,
  name: createPlainTextSchema({ min: 1, max: 80 }),
  role: UserRoleSchema,
  isActive: z.boolean(),
  lastLoginAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type SafeUser = z.infer<typeof SafeUserSchema>;

export const LoginRequestSchema = z.strictObject({
  email: EmailSchema,
  password: LoginPasswordSchema,
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const MfaVerifyRequestSchema = z.strictObject({
  code: MfaCodeSchema,
});
export type MfaVerifyRequest = z.infer<typeof MfaVerifyRequestSchema>;

export const ChangePasswordRequestSchema = z.strictObject({
  currentPassword: LoginPasswordSchema,
  newPassword: NewPasswordSchema,
});
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

export const AcceptInviteRequestSchema = z.strictObject({
  token: InviteTokenSchema,
  name: createPlainTextSchema({ min: 1, max: 80 }),
  password: NewPasswordSchema,
});
export type AcceptInviteRequest = z.infer<typeof AcceptInviteRequestSchema>;

export const InviteUserRequestSchema = z.strictObject({
  email: EmailSchema,
  name: createPlainTextSchema({ min: 1, max: 80 }),
  role: UserRoleSchema,
  currentPassword: LoginPasswordSchema,
});
export type InviteUserRequest = z.infer<typeof InviteUserRequestSchema>;

export const ResetMfaRequestSchema = z.strictObject({
  currentPassword: LoginPasswordSchema,
});
export type ResetMfaRequest = z.infer<typeof ResetMfaRequestSchema>;

export const MfaEnrollInitiateRequestSchema = z.strictObject({
  email: EmailSchema,
  password: LoginPasswordSchema,
  enrollmentToken: z.string().trim().min(16).max(128),
});
export type MfaEnrollInitiateRequest = z.infer<typeof MfaEnrollInitiateRequestSchema>;

export const MfaEnrollConfirmRequestSchema = z.strictObject({
  code: z.string().trim().regex(/^\d{6}$/, 'Must be a 6-digit TOTP code'),
});
export type MfaEnrollConfirmRequest = z.infer<typeof MfaEnrollConfirmRequestSchema>;

export const SessionItemSchema = z.strictObject({
  publicId: z.string(),
  ipHash: z.string(),
  userAgent: z.string(),
  createdAt: z.coerce.date(),
  lastSeenAt: z.coerce.date(),
  isCurrent: z.boolean(),
});
export type SessionItem = z.infer<typeof SessionItemSchema>;

export const UpdateUserStatusRequestSchema = z.strictObject({
  isActive: z.boolean(),
});
export type UpdateUserStatusRequest = z.infer<typeof UpdateUserStatusRequestSchema>;

