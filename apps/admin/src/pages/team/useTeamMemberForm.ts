import { useState, useEffect, useRef } from 'react';
import {
  CreateTeamMemberSchema,
  ErrorCodes,
  type TeamMember,
} from '@site/shared';
import {
  createTeamMember,
  updateTeamMember,
  mapValidationErrorsToFields,
  ApiError,
} from '../../api/client.js';

export interface CredentialItem {
  _clientId: string;
  text: string;
}

export interface ErrorSummaryItem {
  field: string;
  message: string;
  targetId: string;
}

export function generateClientId(): string {
  return `team_cred_${Math.random().toString(36).substring(2, 11)}`;
}

export interface UseTeamMemberFormProps {
  member: TeamMember | null;
  onSuccess: (member: TeamMember, isEdit: boolean) => void;
  onClose: () => void;
  onReload?: () => void;
}

function extractMemberState(member: TeamMember | null) {
  return {
    name: member?.name ?? '',
    roleTitle: member?.roleTitle ?? '',
    bio: member?.bio ?? '',
    credentials: (member?.credentials ?? []).join('|'),
    order: member?.order ?? 0,
    status: member?.status ?? ('draft' as const),
  };
}

export function useTeamMemberForm({
  member,
  onSuccess,
  onClose,
  onReload,
}: UseTeamMemberFormProps) {
  const isEdit = Boolean(member);
  const initialState = extractMemberState(member);

  const [name, setName] = useState(initialState.name);
  const [roleTitle, setRoleTitle] = useState(initialState.roleTitle);
  const [bio, setBio] = useState(initialState.bio);
  const [credentials, setCredentials] = useState<CredentialItem[]>(() =>
    (member?.credentials ?? []).map((text) => ({
      _clientId: generateClientId(),
      text,
    })),
  );
  const [order, setOrder] = useState<number>(initialState.order);
  const [status, setStatus] = useState<'draft' | 'published'>(initialState.status);

  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [unmappedErrors, setUnmappedErrors] = useState<string[]>([]);
  const [errorSummary, setErrorSummary] = useState<ErrorSummaryItem[]>([]);

  // Conflict, not found, generic and rate limit errors
  const [conflictDetected, setConflictDetected] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [genericError, setGenericError] = useState<string | null>(null);
  const [rateLimitSeconds, setRateLimitSeconds] = useState<number | null>(null);

  // Dirty and reload confirmations
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [showReloadConfirm, setShowReloadConfirm] = useState(false);

  const initialRef = useRef(initialState);

  useEffect(() => {
    const s = extractMemberState(member);
    setName(s.name);
    setRoleTitle(s.roleTitle);
    setBio(s.bio);
    setCredentials(
      (member?.credentials ?? []).map((text) => ({
        _clientId: generateClientId(),
        text,
      })),
    );
    setOrder(s.order);
    setStatus(s.status);
    initialRef.current = s;
  }, [member]);

  const isDirty =
    name !== initialRef.current.name ||
    roleTitle !== initialRef.current.roleTitle ||
    bio !== initialRef.current.bio ||
    credentials.map((c) => c.text).join('|') !== initialRef.current.credentials ||
    order !== initialRef.current.order ||
    status !== initialRef.current.status;

  // Rate limit countdown
  useEffect(() => {
    if (rateLimitSeconds === null || rateLimitSeconds <= 0) return;
    const interval = setInterval(() => {
      setRateLimitSeconds((prev) => (prev !== null && prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [rateLimitSeconds]);

  const requestClose = () => {
    if (isDirty) setShowDiscardConfirm(true);
    else onClose();
  };

  const confirmDiscard = () => {
    setShowDiscardConfirm(false);
    onClose();
  };

  const cancelDiscard = () => setShowDiscardConfirm(false);

  const requestReloadLatest = () => {
    if (isDirty) setShowReloadConfirm(true);
    else {
      onReload?.();
      onClose();
    }
  };

  const confirmReloadLatest = () => {
    setShowReloadConfirm(false);
    onReload?.();
    onClose();
  };

  const cancelReloadLatest = () => setShowReloadConfirm(false);

  const mapFieldToTargetId = (path: string): string => {
    if (path.startsWith('credentials.')) return `field-credential-${path.split('.')[1]}`;
    const map: Record<string, string> = {
      name: 'team-name',
      roleTitle: 'team-role-title',
      bio: 'team-bio',
      order: 'team-order',
      status: 'team-status',
    };
    return map[path] || 'team-name';
  };

  const buildSummary = (mapped: { fieldErrors: Record<string, string>; unmappedErrors: string[] }): ErrorSummaryItem[] => [
    ...Object.entries(mapped.fieldErrors).map(([field, msg]) => ({
      field,
      message: msg,
      targetId: mapFieldToTargetId(field),
    })),
    ...mapped.unmappedErrors.map((msg) => ({
      field: 'general',
      message: msg,
      targetId: 'team-modal-errors',
    })),
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setUnmappedErrors([]);
    setErrorSummary([]);
    setGenericError(null);
    setConflictDetected(false);
    setNotFound(false);

    // Payload to validate (credentials as array of strings, order as integer)
    const payload = {
      name,
      roleTitle,
      bio,
      credentials: credentials.map((c) => c.text.trim()),
      order: Number(order) || 0,
      status,
    };

    // 1. Client-side validation using shared schema
    const validationResult = CreateTeamMemberSchema.safeParse(payload);
    if (!validationResult.success) {
      const mapped = mapValidationErrorsToFields(validationResult.error.format());
      setFieldErrors(mapped.fieldErrors);
      setUnmappedErrors(mapped.unmappedErrors);
      const summary = buildSummary(mapped);
      setErrorSummary(summary);
      const first = summary[0];
      if (first) {
        setTimeout(() => document.getElementById(first.targetId)?.focus(), 10);
      }
      return;
    }

    // 2. Submission to API
    setIsSaving(true);
    try {
      if (isEdit && member) {
        const res = await updateTeamMember(member.id, member.revision, payload);
        onSuccess(res.data, true);
      } else {
        const res = await createTeamMember(payload);
        onSuccess(res.data, false);
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 400 || err.code === ErrorCodes.VALIDATION_ERROR) {
          if (err.details && typeof err.details === 'object') {
            const mapped = mapValidationErrorsToFields(err.details as Record<string, unknown>);
            setFieldErrors(mapped.fieldErrors);
            setUnmappedErrors(mapped.unmappedErrors);
            setErrorSummary(buildSummary(mapped));
          } else {
            setGenericError(err.message || 'Validation failed');
          }
        } else if (err.status === 409 || err.code === ErrorCodes.CONFLICT) {
          setConflictDetected(true);
        } else if (err.status === 404 || err.code === ErrorCodes.NOT_FOUND) {
          setNotFound(true);
          onReload?.();
        } else if (err.status === 429) {
          const secs = err.retryAfterSeconds;
          if (secs !== null && secs !== undefined) {
            setRateLimitSeconds(secs);
          } else {
            setRateLimitSeconds(null);
            setGenericError('Too many requests. Please wait a moment and try again.');
          }
        } else {
          setGenericError(err.message || 'An error occurred while saving');
        }
      } else {
        setGenericError('An unexpected error occurred');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return {
    isEdit,
    name,
    setName,
    roleTitle,
    setRoleTitle,
    bio,
    setBio,
    credentials,
    setCredentials,
    order,
    setOrder,
    status,
    setStatus,
    isSaving,
    isDirty,
    fieldErrors,
    unmappedErrors,
    errorSummary,
    conflictDetected,
    setConflictDetected,
    notFound,
    genericError,
    rateLimitSeconds,
    showDiscardConfirm,
    requestClose,
    confirmDiscard,
    cancelDiscard,
    showReloadConfirm,
    requestReloadLatest,
    confirmReloadLatest,
    cancelReloadLatest,
    handleSubmit,
  };
}
