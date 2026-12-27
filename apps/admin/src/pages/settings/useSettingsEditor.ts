import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getSetting,
  updateSetting,
  mapValidationErrorsToFields,
  ApiError,
  type SettingKey,
} from '../../api/client.js';
import { getSettingSchema } from '@site/shared';
import {
  SETTING_META_MAP,
  getDefaultSettingData,
  type SettingMetaInfo,
} from './settingsTypes.js';
import { sanitizeContactSetting, type SiteContactFormData } from './SiteContactForm.js';
import { sanitizeSocialSetting, type SiteSocialFormData } from './SiteSocialForm.js';
import { sanitizeNotificationsSetting, type SiteNotificationsFormData } from './SiteNotificationsForm.js';
import { sanitizeHeroSetting, type HomeHeroFormData } from './HomeHeroForm.js';
import { sanitizeTrustItemsSetting } from './HomeTrustItemsForm.js';
import { sanitizeEngagementSetting, type HomeEngagementFormData } from './HomeEngagementForm.js';
import { sanitizeStorySetting, type CompanyStoryFormData } from './CompanyStoryForm.js';

export interface UseSettingsEditorResult {
  key: SettingKey;
  meta: SettingMetaInfo;
  isLoading: boolean;
  loadError: string | null;
  isCorrupted: boolean;
  corruptedRawJson: string | null;
  revision: number | null;
  formData: unknown;
  setFormData: React.Dispatch<React.SetStateAction<unknown>>;
  isDirty: boolean;
  setIsDirty: React.Dispatch<React.SetStateAction<boolean>>;
  isSaving: boolean;
  saveSuccess: boolean;
  conflictDetected: boolean;
  setConflictDetected: React.Dispatch<React.SetStateAction<boolean>>;
  rateLimitSeconds: number | null;
  fieldErrors: Record<string, string>;
  unmappedErrors: string[];
  errorSummary: Array<{ field: string; message: string; targetId: string }>;
  showLeaveConfirm: boolean;
  setShowLeaveConfirm: React.Dispatch<React.SetStateAction<boolean>>;
  showReloadConfirm: boolean;
  setShowReloadConfirm: React.Dispatch<React.SetStateAction<boolean>>;
  handleSave: () => Promise<boolean>;
  handleReloadLatest: () => Promise<void>;
  retryLoad: () => void;
}

export function useSettingsEditor(key: SettingKey): UseSettingsEditorResult {
  const meta = SETTING_META_MAP[key];

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isCorrupted, setIsCorrupted] = useState<boolean>(false);
  const [corruptedRawJson, setCorruptedRawJson] = useState<string | null>(null);
  const [revision, setRevision] = useState<number | null>(null);

  const [formData, setFormData] = useState<unknown>(() => getDefaultSettingData(key));
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [conflictDetected, setConflictDetected] = useState<boolean>(false);
  const [rateLimitSeconds, setRateLimitSeconds] = useState<number | null>(null);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [unmappedErrors, setUnmappedErrors] = useState<string[]>([]);
  const [errorSummary, setErrorSummary] = useState<
    Array<{ field: string; message: string; targetId: string }>
  >([]);

  const [showLeaveConfirm, setShowLeaveConfirm] = useState<boolean>(false);
  const [showReloadConfirm, setShowReloadConfirm] = useState<boolean>(false);
  const [reloadTrigger, setReloadTrigger] = useState<number>(0);

  // Dirty tracking tab-close protection
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Rate limit countdown timer
  useEffect(() => {
    if (rateLimitSeconds === null || rateLimitSeconds <= 0) return;
    const timer = setInterval(() => {
      setRateLimitSeconds((prev) => (prev !== null && prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [rateLimitSeconds]);

  // Load setting data
  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await getSetting(key);
      if (res.status === 'found') {
        const item = res.data;
        setRevision(item.revision);
        if (item.corrupted === true) {
          setIsCorrupted(true);
          const rawString = JSON.stringify(item.value, null, 2);
          setCorruptedRawJson(
            rawString.length > 2000
              ? `${rawString.slice(0, 2000)}\n... [truncated]`
              : rawString,
          );
          setFormData(getDefaultSettingData(key));
        } else {
          setIsCorrupted(false);
          setCorruptedRawJson(null);
          setFormData(item.value);
        }
      } else {
        setRevision(null);
        setIsCorrupted(false);
        setCorruptedRawJson(null);
        setFormData(getDefaultSettingData(key));
      }
      setIsDirty(false);
      setConflictDetected(false);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load setting');
    } finally {
      setIsLoading(false);
    }
  }, [key]);

  useEffect(() => {
    void loadData();
  }, [loadData, reloadTrigger]);

  const retryLoad = useCallback(() => {
    setReloadTrigger((c) => c + 1);
  }, []);

  const handleReloadLatest = useCallback(async () => {
    await loadData();
    setShowReloadConfirm(false);
    setConflictDetected(false);
  }, [loadData]);

  const firstErrorRef = useRef<string | null>(null);

  const handleSave = async (): Promise<boolean> => {
    setIsSaving(true);
    setSaveSuccess(false);
    setFieldErrors({});
    setUnmappedErrors([]);
    setErrorSummary([]);
    setRateLimitSeconds(null);

    // Sanitize payload per setting key
    let payload = formData;
    if (key === 'site.contact') {
      payload = sanitizeContactSetting(formData as SiteContactFormData);
    } else if (key === 'site.social') {
      payload = sanitizeSocialSetting(formData as SiteSocialFormData);
    } else if (key === 'site.notifications') {
      payload = sanitizeNotificationsSetting(formData as SiteNotificationsFormData);
    } else if (key === 'home.hero') {
      payload = sanitizeHeroSetting(formData as HomeHeroFormData);
    } else if (key === 'home.trustItems') {
      payload = sanitizeTrustItemsSetting(formData);
    } else if (key === 'home.engagement') {
      payload = sanitizeEngagementSetting(formData as HomeEngagementFormData);
    } else if (key === 'company.story') {
      payload = sanitizeStorySetting(formData as CompanyStoryFormData);
    }

    // Client-side schema validation
    const schema = getSettingSchema(key);
    if (schema) {
      const parsed = schema.safeParse(payload);
      if (!parsed.success) {
        const mapped = mapValidationErrorsToFields(parsed.error.format());
        setFieldErrors(mapped.fieldErrors);
        setUnmappedErrors(mapped.unmappedErrors);

        const summaryList: Array<{ field: string; message: string; targetId: string }> = [];
        for (const [fieldPath, msg] of Object.entries(mapped.fieldErrors)) {
          const targetId = `field-${fieldPath.replace(/\./g, '-')}`;
          summaryList.push({ field: fieldPath, message: msg, targetId });
        }
        for (const unmapped of mapped.unmappedErrors) {
          summaryList.push({ field: 'form', message: unmapped, targetId: 'setting-form' });
        }
        setErrorSummary(summaryList);

        if (summaryList.length > 0 && summaryList[0]) {
          firstErrorRef.current = summaryList[0].targetId;
          const el = document.getElementById(summaryList[0].targetId);
          el?.focus();
        }

        setIsSaving(false);
        return false;
      }
      payload = parsed.data;
    }

    try {
      const res = await updateSetting(
        key,
        payload,
        revision !== null && revision !== undefined ? revision : undefined,
      );

      setRevision(res.data.revision);
      setFormData(res.data.value);
      setIsCorrupted(false);
      setCorruptedRawJson(null);
      setIsDirty(false);
      setConflictDetected(false);
      setSaveSuccess(true);
      setIsSaving(false);
      return true;
    } catch (err: unknown) {
      setIsSaving(false);
      const isApiError =
        err instanceof ApiError ||
        (typeof err === 'object' && err !== null && 'status' in err);

      if (isApiError) {
        const errorObj = err as { status: number; retryAfterSeconds?: number; details?: unknown };
        if (errorObj.status === 409) {
          setConflictDetected(true);
          return false;
        }
        if (errorObj.status === 429) {
          setRateLimitSeconds(typeof errorObj.retryAfterSeconds === 'number' ? errorObj.retryAfterSeconds : -1);
          return false;
        }
        if (errorObj.status === 428) {
          setUnmappedErrors(['Precondition Required: The setting was modified or an If-Match header is required. Please reload the page and try again.']);
          return false;
        }
        if (errorObj.status === 400 && errorObj.details) {
          const mapped = mapValidationErrorsToFields(errorObj.details);
          setFieldErrors(mapped.fieldErrors);
          setUnmappedErrors(mapped.unmappedErrors);

          const summaryList: Array<{ field: string; message: string; targetId: string }> = [];
          for (const [fieldPath, msg] of Object.entries(mapped.fieldErrors)) {
            const targetId = `field-${fieldPath.replace(/\./g, '-')}`;
            summaryList.push({ field: fieldPath, message: msg, targetId });
          }
          for (const unmapped of mapped.unmappedErrors) {
            summaryList.push({ field: 'form', message: unmapped, targetId: 'setting-form' });
          }
          setErrorSummary(summaryList);
          return false;
        }
      }
      setUnmappedErrors([err instanceof Error ? err.message : 'Failed to save setting']);
      return false;
    }
  };

  return {
    key,
    meta,
    isLoading,
    loadError,
    isCorrupted,
    corruptedRawJson,
    revision,
    formData,
    setFormData,
    isDirty,
    setIsDirty,
    isSaving,
    saveSuccess,
    conflictDetected,
    setConflictDetected,
    rateLimitSeconds,
    fieldErrors,
    unmappedErrors,
    errorSummary,
    showLeaveConfirm,
    setShowLeaveConfirm,
    showReloadConfirm,
    setShowReloadConfirm,
    handleSave,
    handleReloadLatest,
    retryLoad,
  };
}
