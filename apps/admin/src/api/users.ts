import {
  SafeUserSchema,
  ObjectIdSchema,
  UpdateUserStatusRequestSchema,
  type UpdateUserStatusRequest,
  InviteUserRequestSchema,
  type InviteUserRequest,
  ResetMfaRequestSchema,
  type ResetMfaRequest,
  ErrorCodes,
  z,
} from '@site/shared';
import { apiFetch, ApiError } from './core.js';

export const ListUsersResponseSchema = z.strictObject({
  users: z.array(SafeUserSchema),
});
export type ListUsersResponse = z.infer<typeof ListUsersResponseSchema>;

export const UpdateUserStatusResponseSchema = z.strictObject({
  success: z.literal(true),
  user: SafeUserSchema,
});
export type UpdateUserStatusResponse = z.infer<typeof UpdateUserStatusResponseSchema>;

export const InviteUserResponseSchema = z.strictObject({
  success: z.literal(true),
  user: SafeUserSchema,
});
export type InviteUserResponse = z.infer<typeof InviteUserResponseSchema>;

export const ResetUserMfaResponseSchema = z.strictObject({
  success: z.literal(true),
  message: z.string(),
  enrollmentToken: z.string(),
});
export type ResetUserMfaResponse = z.infer<typeof ResetUserMfaResponseSchema>;

/**
 * GET /api/v1/admin/users
 * Lists all administrative users sorted by createdAt desc.
 */
export async function listUsers(signal?: AbortSignal): Promise<ListUsersResponse> {
  const result = await apiFetch('/api/v1/admin/users', ListUsersResponseSchema, {
    method: 'GET',
    signal,
  });
  return result.data;
}

/**
 * PATCH /api/v1/admin/users/:id
 * Updates administrative user status (isActive).
 * Validates ObjectId and request body client-side before dispatching.
 */
export async function updateUserStatus(
  id: string,
  body: UpdateUserStatusRequest,
): Promise<UpdateUserStatusResponse> {
  const idResult = ObjectIdSchema.safeParse(id);
  if (!idResult.success) {
    throw new ApiError({
      status: 400,
      code: ErrorCodes.VALIDATION_ERROR,
      message: 'Invalid user ID format',
      details: idResult.error.format(),
    });
  }

  const parsedBody = UpdateUserStatusRequestSchema.parse(body);

  const result = await apiFetch(
    `/api/v1/admin/users/${encodeURIComponent(id)}`,
    UpdateUserStatusResponseSchema,
    {
      method: 'PATCH',
      body: parsedBody,
    },
  );
  return result.data;
}

/**
 * POST /api/v1/admin/users/invite
 * Invites a new administrative user.
 * Validates request body client-side with InviteUserRequestSchema before dispatching.
 */
export async function inviteUser(body: InviteUserRequest): Promise<InviteUserResponse> {
  const parsedBody = InviteUserRequestSchema.parse(body);

  const result = await apiFetch('/api/v1/admin/users/invite', InviteUserResponseSchema, {
    method: 'POST',
    body: parsedBody,
  });
  return result.data;
}

/**
 * POST /api/v1/admin/users/:id/reset-mfa
 * Resets MFA for target user and returns a 1-hour enrollment token.
 * Validates ObjectId and request body client-side before dispatching.
 */
export async function resetUserMfa(
  id: string,
  body: ResetMfaRequest,
): Promise<ResetUserMfaResponse> {
  const idResult = ObjectIdSchema.safeParse(id);
  if (!idResult.success) {
    throw new ApiError({
      status: 400,
      code: ErrorCodes.VALIDATION_ERROR,
      message: 'Invalid user ID format',
      details: idResult.error.format(),
    });
  }

  const parsedBody = ResetMfaRequestSchema.parse(body);

  const result = await apiFetch(
    `/api/v1/admin/users/${encodeURIComponent(id)}/reset-mfa`,
    ResetUserMfaResponseSchema,
    {
      method: 'POST',
      body: parsedBody,
    },
  );
  return result.data;
}
