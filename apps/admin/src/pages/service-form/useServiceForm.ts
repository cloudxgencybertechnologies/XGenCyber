import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ObjectIdSchema, type Category } from '@site/shared';
import {
  getService,
  createService,
  updateService,
  publishService,
  unpublishService,
  listGroups,
  listServices,
  mapValidationErrorsToFields,
  parseValidationErrors,
  ApiError,
  type ServiceGroup,
  type AdminServiceListItem,
  type AdminServiceDetail,
} from '../../api/client.js';
import {
  type ServiceFormData,
  createDefaultFormData,
  serviceDetailToFormData,
  formDataToCreatePayload,
  formDataToUpdatePayload,
  generateSlugFromTitle,
  validateServiceFormData,
  getFieldTargetId,
} from '../serviceFormUtils.js';

export function useServiceForm(mode: 'create' | 'edit', id: string | undefined) {
  const navigate = useNavigate();

  const [formData, setFormData] = useState<ServiceFormData>(() => createDefaultFormData('security'));
  const [currentService, setCurrentService] = useState<AdminServiceDetail | null>(null);
  const [groups, setGroups] = useState<ServiceGroup[]>([]);
  const [otherServices, setOtherServices] = useState<AdminServiceListItem[]>([]);
  const [revision, setRevision] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [isInvalidId, setIsInvalidId] = useState<boolean>(false);
  const [isNotFound, setIsNotFound] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [hasUserEditedSlug, setHasUserEditedSlug] = useState<boolean>(mode === 'edit');
  const [showConflictDialog, setShowConflictDialog] = useState<boolean>(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState<boolean>(false);
  const [showReloadConfirm, setShowReloadConfirm] = useState<boolean>(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [errorSummary, setErrorSummary] = useState<Array<{ field: string; message: string; targetId: string }>>([]);
  const [unmappedErrors, setUnmappedErrors] = useState<string[]>([]);
  const [publishErrors, setPublishErrors] = useState<string[]>([]);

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

  useEffect(() => {
    let isCancelled = false;
    async function loadData() {
      setIsLoading(true);
      setLoadError(null);
      if (mode === 'edit' && (!id || !ObjectIdSchema.safeParse(id).success)) {
        setIsInvalidId(true);
        setIsLoading(false);
        return;
      }
      try {
        const [groupsRes, servicesRes] = await Promise.all([listGroups(), listServices({ limit: 200 })]);
        if (isCancelled) return;
        setGroups(groupsRes.data);
        setOtherServices(servicesRes.data.filter((s) => s.id !== id));
        if (mode === 'edit' && id) {
          try {
            const serviceRes = await getService(id);
            if (isCancelled) return;
            setCurrentService(serviceRes.data);
            setRevision(serviceRes.data.revision);
            setFormData(serviceDetailToFormData(serviceRes.data));
            setIsDirty(false);
          } catch (err) {
            if (isCancelled) return;
            if (err instanceof ApiError && err.status === 404) setIsNotFound(true);
            else setLoadError(err instanceof Error ? err.message : 'Failed to load service');
          }
        }
      } catch (err) {
        if (!isCancelled) setLoadError(err instanceof Error ? err.message : 'Failed to initialize form dependencies');
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    }
    void loadData();
    return () => { isCancelled = true; };
  }, [mode, id]);

  const updateFormField = <K extends keyof ServiceFormData>(field: K, value: ServiceFormData[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setIsDirty(true);
    if (fieldErrors[field as string]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field as string];
        return next;
      });
    }
  };

  const handleTitleChange = (val: string) => {
    updateFormField('title', val);
    if (mode === 'create' && !hasUserEditedSlug) {
      setFormData((prev) => ({ ...prev, slug: generateSlugFromTitle(val) }));
    }
  };

  const handleSlugChange = (val: string) => {
    setHasUserEditedSlug(true);
    updateFormField('slug', val);
  };

  const handleCategoryChange = (val: Category) => {
    updateFormField('category', val);
    const currentGroup = groups.find((g) => g.id === formData.group);
    if (currentGroup && currentGroup.category !== val) {
      updateFormField('group', '');
    }
  };

  const focusField = (targetId: string) => {
    const el = document.getElementById(targetId);
    if (el) {
      el.focus();
      if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSave = async (): Promise<boolean> => {
    const validation = validateServiceFormData(formData, mode);
    if (!validation.isValid) {
      setFieldErrors(validation.fieldErrors);
      setErrorSummary(validation.errorSummary);
      if (validation.errorSummary[0]) focusField(validation.errorSummary[0].targetId);
      return false;
    }
    setIsSaving(true);
    setFieldErrors({});
    setErrorSummary([]);
    setUnmappedErrors([]);
    setPublishErrors([]);
    setStatusMessage(null);
    try {
      if (mode === 'create') {
        const res = await createService(formDataToCreatePayload(formData));
        setIsDirty(false);
        navigate(`/services/${res.data.id}`, { state: { successMessage: 'Service created successfully' } });
        return true;
      } else if (mode === 'edit' && id) {
        const res = await updateService(id, revision, formDataToUpdatePayload(formData));
        setCurrentService(res.data);
        setRevision(res.data.revision);
        setFormData(serviceDetailToFormData(res.data));
        setIsDirty(false);
        setStatusMessage('Service saved successfully.');
        return true;
      }
      return false;
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) setShowConflictDialog(true);
        else if (err.status === 400 && err.details) {
          const mapped = mapValidationErrorsToFields(err.details);
          setFieldErrors(mapped.fieldErrors);
          setUnmappedErrors(mapped.unmappedErrors.length > 0 ? mapped.unmappedErrors : [err.message]);
          const firstKey = Object.keys(mapped.fieldErrors)[0];
          if (firstKey) focusField(getFieldTargetId(firstKey));
        } else setUnmappedErrors([err.message]);
      } else setUnmappedErrors([err instanceof Error ? err.message : 'An unexpected error occurred']);
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!id) return;
    setIsPublishing(true);
    setPublishErrors([]);
    setStatusMessage(null);
    try {
      let currentRev = revision;
      if (isDirty) {
        const saved = await handleSave();
        if (!saved) { setIsPublishing(false); return; }
        const refreshed = await getService(id);
        currentRev = refreshed.data.revision;
        setRevision(currentRev);
        setCurrentService(refreshed.data);
      }
      const res = await publishService(id, currentRev);
      setCurrentService(res.data);
      setRevision(res.data.revision);
      setStatusMessage('Service published successfully.');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 400 && err.details) {
          const parsed = parseValidationErrors(err.details);
          setPublishErrors(parsed.length > 0 ? parsed : [err.message]);
        } else if (err.status === 409) setShowConflictDialog(true);
        else setPublishErrors([err.message]);
      } else setPublishErrors([err instanceof Error ? err.message : 'Failed to publish service']);
    } finally {
      setIsPublishing(false);
    }
  };

  const handleUnpublish = async () => {
    if (!id) return;
    setIsPublishing(true);
    setPublishErrors([]);
    setStatusMessage(null);
    try {
      const res = await unpublishService(id, revision);
      setCurrentService(res.data);
      setRevision(res.data.revision);
      setStatusMessage('Service unpublished and reverted to draft.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setShowConflictDialog(true);
      else setPublishErrors([err instanceof Error ? err.message : 'Failed to unpublish service']);
    } finally {
      setIsPublishing(false);
    }
  };

  const handleReloadLatest = async () => {
    if (!id) return;
    try {
      setIsLoading(true);
      const res = await getService(id);
      setCurrentService(res.data);
      setRevision(res.data.revision);
      setFormData(serviceDetailToFormData(res.data));
      setIsDirty(false);
      setFieldErrors({});
      setErrorSummary([]);
      setUnmappedErrors([]);
      setShowConflictDialog(false);
      setStatusMessage('Reloaded latest version from server.');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to reload service');
    } finally {
      setIsLoading(false);
    }
  };

  return {
    navigate, formData, currentService, groups, otherServices, revision,
    isLoading, isSaving, isPublishing, isInvalidId, isNotFound, loadError, statusMessage,
    isDirty, setIsDirty, showConflictDialog, setShowConflictDialog,
    showLeaveConfirm, setShowLeaveConfirm, showReloadConfirm, setShowReloadConfirm,
    fieldErrors, errorSummary, unmappedErrors, publishErrors,
    updateFormField, handleTitleChange, handleSlugChange, handleCategoryChange,
    focusField, handleSave, handlePublish, handleUnpublish, handleReloadLatest,
  };
}

