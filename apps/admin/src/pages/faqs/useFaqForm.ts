import { useState, useEffect, useRef } from 'react';
import {
  CreateFaqSchema,
  ErrorCodes,
  type Faq,
  type FaqScope,
} from '@site/shared';
import {
  createFaq,
  updateFaq,
  mapValidationErrorsToFields,
  ApiError,
} from '../../api/client.js';

export interface ErrorSummaryItem {
  field: string;
  message: string;
  targetId: string;
}

export interface UseFaqFormProps {
  faq: Faq | null;
  defaultScope?: FaqScope;
  onSuccess: (faq: Faq, isEdit: boolean) => void;
  onClose: () => void;
  onReload?: () => void;
}

function extractFaqState(faq: Faq | null, defaultScope?: FaqScope) {
  return {
    question: faq?.question ?? '',
    answer: faq?.answer ?? '',
    scope: faq?.scope ?? defaultScope ?? ('home' as FaqScope),
    order: faq?.order ?? 0,
    status: faq?.status ?? ('draft' as const),
  };
}

export function useFaqForm({
  faq,
  defaultScope,
  onSuccess,
  onClose,
  onReload,
}: UseFaqFormProps) {
  const isEdit = Boolean(faq);
  const initialState = extractFaqState(faq, defaultScope);

  const [question, setQuestion] = useState(initialState.question);
  const [answer, setAnswer] = useState(initialState.answer);
  const [scope, setScope] = useState<FaqScope>(initialState.scope);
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
    const s = extractFaqState(faq, defaultScope);
    setQuestion(s.question);
    setAnswer(s.answer);
    setScope(s.scope);
    setOrder(s.order);
    setStatus(s.status);
    initialRef.current = s;
  }, [faq, defaultScope]);

  const isDirty =
    question !== initialRef.current.question ||
    answer !== initialRef.current.answer ||
    scope !== initialRef.current.scope ||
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

  const mapFieldToTargetId = (field: string): string => {
    const map: Record<string, string> = {
      question: 'faq-question',
      answer: 'faq-answer',
      scope: 'faq-scope',
      order: 'faq-order',
      status: 'faq-status',
    };
    return map[field] || 'faq-question';
  };

  const buildSummary = (mapped: {
    fieldErrors: Record<string, string>;
    unmappedErrors: string[];
  }): ErrorSummaryItem[] => [
    ...Object.entries(mapped.fieldErrors).map(([field, msg]) => ({
      field,
      message: msg,
      targetId: mapFieldToTargetId(field),
    })),
    ...mapped.unmappedErrors.map((msg) => ({
      field: 'general',
      message: msg,
      targetId: 'faq-modal-errors',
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

    const payload = {
      question: question.trim(),
      answer: answer.trim(),
      scope,
      order: Number(order) || 0,
      status,
    };

    // 1. Client-side validation using shared schema
    const validationResult = CreateFaqSchema.safeParse(payload);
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
      if (isEdit && faq) {
        const res = await updateFaq(faq.id, faq.revision, payload);
        onSuccess(res.data, true);
      } else {
        const res = await createFaq(payload);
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
    question,
    setQuestion,
    answer,
    setAnswer,
    scope,
    setScope,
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
