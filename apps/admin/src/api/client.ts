import type {
  AdminAuditLogItem,
  AdminServicesQuery,
  AdminServiceListItem,
  AdminServiceDetail,
  ReorderServicesRequest,
  ServiceGroup,
  CreateServiceGroup,
  UpdateServiceGroup,
  CreateService,
  UpdateService,
  SettingKey,
  TeamMember,
  CreateTeamMember,
  UpdateTeamMember,
  Faq,
  CreateFaq,
  UpdateFaq,
  FaqScope,
  AdminLeadListItem,
  AdminLeadDetail,
  AdminLeadsQuery,
  UpdateLeadStatusRequest,
  AddLeadNoteRequest,
  LeadStatus,
  InterestCategory,
  LeadNote,
} from '@site/shared';

export type {
  AdminAuditLogItem,
  AdminServicesQuery,
  AdminServiceListItem,
  AdminServiceDetail,
  ReorderServicesRequest,
  ServiceGroup,
  CreateServiceGroup,
  UpdateServiceGroup,
  CreateService,
  UpdateService,
  SettingKey,
  TeamMember,
  CreateTeamMember,
  UpdateTeamMember,
  Faq,
  CreateFaq,
  UpdateFaq,
  FaqScope,
  AdminLeadListItem,
  AdminLeadDetail,
  AdminLeadsQuery,
  UpdateLeadStatusRequest,
  AddLeadNoteRequest,
  LeadStatus,
  InterestCategory,
  LeadNote,
};

export {
  type ApiErrorParams,
  ApiError,
  formatIfMatch,
  parseETag,
  getCachedCsrfToken,
  setCachedCsrfToken,
  clearCachedCsrfToken,
  setOnUnauthenticated,
  triggerUnauthenticated,
  type ApiResponse,
  apiFetch,
  parseErrorBody,
  getCsrfToken,
  SuccessResponseSchema,
  type SuccessResponse,
} from './core.js';

export {
  parseValidationErrors,
  type MappedValidationErrors,
  mapValidationErrorsToFields,
} from './validation.js';

export {
  getMe,
  login,
  verifyMfa,
  logout,
  MfaEnrollInitiateResponseSchema,
  enrollInitiate,
  enrollStart,
  enrollConfirm,
  AcceptInviteResponseSchema,
  acceptInvite,
  changePassword,
  listSessions,
  revokeSession,
} from './auth.js';

export {
  DashboardResponseSchema,
  type DashboardResponse,
  getDashboard,
} from './dashboard.js';

export {
  AuditLogsResponseSchema,
  type AuditLogsResponse,
  type ListAuditLogsQuery,
  listAuditLogs,
} from './audit.js';

export {
  ListServicesResponseSchema,
  type ListServicesResponse,
  listServices,
  ServiceDetailResponseSchema,
  type ServiceDetailResponse,
  getService,
  createService,
  updateService,
  publishService,
  unpublishService,
  deleteService,
  reorderServices,
} from './services.js';

export {
  ListGroupsResponseSchema,
  type ListGroupsResponse,
  listGroups,
  GroupResponseSchema,
  type GroupResponse,
  createGroup,
  updateGroup,
  deleteGroup,
} from './groups.js';

export {
  SettingItemSchema,
  type SettingItem,
  SettingDetailResponseSchema,
  type SettingDetailResponse,
  type GetSettingResult,
  getSetting,
  updateSetting,
} from './settings.js';

export {
  ListTeamResponseSchema,
  type ListTeamResponse,
  TeamMemberDetailResponseSchema,
  type TeamMemberDetailResponse,
  listTeam,
  createTeamMember,
  updateTeamMember,
  deleteTeamMember,
} from './team.js';

export {
  ListFaqsResponseSchema,
  type ListFaqsResponse,
  FaqDetailResponseSchema,
  type FaqDetailResponse,
  listFaqs,
  createFaq,
  updateFaq,
  deleteFaq,
} from './faqs.js';

export {
  ListLeadsResponseSchema,
  type ListLeadsResponse,
  LeadDetailResponseSchema,
  type LeadDetailResponse,
  listLeads,
  getLead,
  updateLeadStatus,
  addLeadNote,
  deleteLead,
  exportLeadsCsv,
  parseFilenameFromContentDisposition,
} from './leads.js';
export {
  ListUsersResponseSchema,
  type ListUsersResponse,
  UpdateUserStatusResponseSchema,
  type UpdateUserStatusResponse,
  InviteUserResponseSchema,
  type InviteUserResponse,
  ResetUserMfaResponseSchema,
  type ResetUserMfaResponse,
  listUsers,
  updateUserStatus,
  inviteUser,
  resetUserMfa,
} from './users.js';

export {
  listDownloads,
  getDownload,
  createDownload,
  updateDownload,
  uploadDownloadFile,
  publishDownload,
  unpublishDownload,
  deleteDownload,
} from './downloads.js';

export {
  listPosts,
  getPost,
  createPost,
  updatePost,
  uploadPostCover,
  deletePostCover,
  publishPost,
  unpublishPost,
  deletePost,
} from './blog.js';

export {
  listNewsItems,
  getNewsItem,
  createNewsItem,
  updateNewsItem,
  publishNewsItem,
  unpublishNewsItem,
  deleteNewsItem,
} from './newsroom.js';

export {
  listTestimonials,
  getTestimonial,
  createTestimonial,
  updateTestimonial,
  publishTestimonial,
  unpublishTestimonial,
  deleteTestimonial,
} from './testimonials.js';

export {
  listGalleryItems,
  getGalleryItem,
  createGalleryItem,
  updateGalleryItem,
  uploadGalleryItemImage,
  deleteGalleryItemImage,
  publishGalleryItem,
  unpublishGalleryItem,
  deleteGalleryItem,
} from './gallery.js';
