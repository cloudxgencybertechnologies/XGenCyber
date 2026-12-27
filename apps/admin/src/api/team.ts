import {
  TeamMemberSchema,
  CreateTeamMemberSchema,
  UpdateTeamMemberSchema,
  type TeamMember,
  type CreateTeamMember,
  type UpdateTeamMember,
  z,
} from '@site/shared';
import { apiFetch, formatIfMatch, SuccessResponseSchema, type SuccessResponse } from './core.js';

export const ListTeamResponseSchema = z.strictObject({
  data: z.array(TeamMemberSchema),
});
export type ListTeamResponse = z.infer<typeof ListTeamResponseSchema>;

export const TeamMemberDetailResponseSchema = z.strictObject({
  data: TeamMemberSchema,
});
export type TeamMemberDetailResponse = z.infer<typeof TeamMemberDetailResponseSchema>;

/**
 * GET /api/v1/admin/team
 * Returns list of team members sorted by order.
 */
export async function listTeam(signal?: AbortSignal): Promise<ListTeamResponse> {
  const result = await apiFetch('/api/v1/admin/team', ListTeamResponseSchema, {
    method: 'GET',
    signal,
  });
  return result.data;
}

/**
 * POST /api/v1/admin/team
 * Creates a team member. Initials are derived server-side (never sent).
 * Starts with revision 0.
 */
export async function createTeamMember(
  body: CreateTeamMember,
): Promise<{ data: TeamMember; revision: number; etag: number | null }> {
  CreateTeamMemberSchema.parse(body);
  const result = await apiFetch('/api/v1/admin/team', TeamMemberDetailResponseSchema, {
    method: 'POST',
    body,
  });
  return {
    data: result.data.data,
    revision: result.data.data.revision,
    etag: result.etag,
  };
}

/**
 * PATCH /api/v1/admin/team/:id
 * Conditionally updates a team member with If-Match revision check.
 */
export async function updateTeamMember(
  id: string,
  revision: number,
  body: UpdateTeamMember,
): Promise<{ data: TeamMember; revision: number; etag: number | null }> {
  UpdateTeamMemberSchema.parse(body);
  const result = await apiFetch(
    `/api/v1/admin/team/${encodeURIComponent(id)}`,
    TeamMemberDetailResponseSchema,
    {
      method: 'PATCH',
      headers: {
        'If-Match': formatIfMatch(revision),
      },
      body,
    },
  );
  return {
    data: result.data.data,
    revision: result.data.data.revision,
    etag: result.etag,
  };
}

/**
 * DELETE /api/v1/admin/team/:id
 * Conditionally deletes a team member with If-Match revision check.
 */
export async function deleteTeamMember(
  id: string,
  revision: number,
): Promise<SuccessResponse> {
  const result = await apiFetch(
    `/api/v1/admin/team/${encodeURIComponent(id)}`,
    SuccessResponseSchema,
    {
      method: 'DELETE',
      headers: {
        'If-Match': formatIfMatch(revision),
      },
    },
  );
  return result.data;
}
