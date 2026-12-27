import React from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { SettingKeySchema, type SettingKey } from '@site/shared';
import { useSettingsEditor } from './settings/useSettingsEditor.js';
import { SettingsEditorBanners } from './settings/SettingsEditorBanners.js';
import { Alert } from '../components/common/Alert.js';
import { Button } from '../components/common/Button.js';
import { ConfirmDialog } from '../components/common/ConfirmDialog.js';
import { SiteContactForm, type SiteContactFormData } from './settings/SiteContactForm.js';
import { SiteSocialForm, type SiteSocialFormData } from './settings/SiteSocialForm.js';
import { SiteNotificationsForm, type SiteNotificationsFormData } from './settings/SiteNotificationsForm.js';
import { HomeHeroForm, type HomeHeroFormData } from './settings/HomeHeroForm.js';
import { HomeTrustItemsForm, type HomeTrustItemsFormData } from './settings/HomeTrustItemsForm.js';
import { HomeEngagementForm, type HomeEngagementFormData } from './settings/HomeEngagementForm.js';
import { CompanyStoryForm, type CompanyStoryFormData } from './settings/CompanyStoryForm.js';

export function SettingsEditorPage(): React.JSX.Element {
  const { key: rawKey } = useParams<{ key: string }>();
  const navigate = useNavigate();
  const parsedKey = SettingKeySchema.safeParse(rawKey);

  if (!parsedKey.success) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <Alert variant="danger">
          <h2 className="text-base font-semibold mb-1">Setting Not Found</h2>
          <p>
            &quot;{rawKey}&quot; is not a valid setting key. Please select a valid setting from the content settings list.
          </p>
        </Alert>
        <Link
          to="/settings"
          className="inline-flex items-center text-sm font-medium text-blue hover:text-blue-hover min-h-[44px]"
        >
          &larr; Back to settings
        </Link>
      </div>
    );
  }

  const settingKey = parsedKey.data as SettingKey;
  return <SettingsEditorContent settingKey={settingKey} navigate={navigate} />;
}

interface SettingsEditorContentProps {
  settingKey: SettingKey;
  navigate: (to: string) => void;
}

function SettingsEditorContent({
  settingKey,
  navigate,
}: SettingsEditorContentProps): React.JSX.Element {
  const {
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
  } = useSettingsEditor(settingKey);

  const handleNavigateBack = () => {
    if (isDirty) {
      setShowLeaveConfirm(true);
    } else {
      navigate('/settings');
    }
  };

  const updateFormData = (updated: unknown) => {
    setFormData(updated);
    setIsDirty(true);
  };

  if (isLoading) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-6" aria-busy="true">
        <div className="h-8 w-48 bg-cream rounded animate-pulse" />
        <div className="h-64 bg-white rounded border border-border animate-pulse" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <Alert variant="danger">
          <strong className="block font-semibold mb-1">Failed to load setting</strong>
          {loadError}
        </Alert>
        <div className="flex items-center gap-3">
          <Button variant="secondary" onClick={retryLoad}>
            Retry
          </Button>
          <Button variant="ghost" onClick={() => navigate('/settings')}>
            &larr; Back to settings
          </Button>
        </div>
      </div>
    );
  }

  const isCreateMode = revision === null;

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      {/* Header & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate">
            <button
              type="button"
              onClick={handleNavigateBack}
              className="text-sm font-medium text-slate hover:text-ink min-h-[44px] flex items-center cursor-pointer"
            >
              &larr; Back to settings
            </button>
            <span>/</span>
            <span className="font-mono text-xs">{settingKey}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ink font-sans mt-1">
            {meta.title}
          </h1>
          <p className="text-sm text-slate mt-0.5">{meta.description}</p>
        </div>

        <div className="flex items-center gap-2">
          {revision !== null ? (
            <span className="inline-flex items-center px-2.5 py-1 rounded-[var(--radius-badge)] text-xs font-mono font-semibold bg-cream text-ink border border-border">
              Revision: {revision}
            </span>
          ) : (
            <span className="inline-flex items-center px-2.5 py-1 rounded-[var(--radius-badge)] text-xs font-semibold bg-soft-blue text-slate">
              Not configured yet
            </span>
          )}
        </div>
      </div>

      {/* Banners: Live status, Corrupted repair, 409 conflict, 429 rate limit, errors */}
      <SettingsEditorBanners
        saveSuccess={saveSuccess}
        isCorrupted={isCorrupted}
        corruptedRawJson={corruptedRawJson}
        conflictDetected={conflictDetected}
        setConflictDetected={setConflictDetected}
        rateLimitSeconds={rateLimitSeconds}
        unmappedErrors={unmappedErrors}
        errorSummary={errorSummary}
        isDirty={isDirty}
        setShowReloadConfirm={setShowReloadConfirm}
        handleReloadLatest={handleReloadLatest}
      />

      {/* Form Dialogs */}
      <ConfirmDialog
        isOpen={showLeaveConfirm}
        title="Unsaved Changes"
        description="You have unsaved changes. Are you sure you want to leave this page? Any unsaved edits will be lost."
        confirmLabel="Leave page"
        cancelLabel="Keep editing"
        variant="danger"
        onConfirm={() => {
          setIsDirty(false);
          setShowLeaveConfirm(false);
          navigate('/settings');
        }}
        onCancel={() => setShowLeaveConfirm(false)}
      />

      <ConfirmDialog
        isOpen={showReloadConfirm}
        title="Discard Local Edits?"
        description="Reloading the latest version will discard all unsaved edits made in this form. Are you sure you want to overwrite your edits?"
        confirmLabel="Discard & Reload"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={() => void handleReloadLatest()}
        onCancel={() => setShowReloadConfirm(false)}
      />

      {/* Form Content */}
      <form
        id="setting-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void handleSave();
        }}
        className="space-y-8 bg-white p-6 rounded-[var(--radius-card)] border border-border shadow-xs"
      >
        {settingKey === 'site.contact' ? (
          <SiteContactForm
            data={formData as SiteContactFormData}
            onChange={updateFormData}
            fieldErrors={fieldErrors}
          />
        ) : settingKey === 'site.social' ? (
          <SiteSocialForm
            data={formData as SiteSocialFormData}
            onChange={updateFormData}
            fieldErrors={fieldErrors}
          />
        ) : settingKey === 'site.notifications' ? (
          <SiteNotificationsForm
            data={formData as SiteNotificationsFormData}
            onChange={updateFormData}
            fieldErrors={fieldErrors}
          />
        ) : settingKey === 'home.hero' ? (
          <HomeHeroForm
            data={formData as HomeHeroFormData}
            onChange={updateFormData}
            fieldErrors={fieldErrors}
          />
        ) : settingKey === 'home.trustItems' ? (
          <HomeTrustItemsForm
            data={formData as HomeTrustItemsFormData}
            onChange={updateFormData}
            fieldErrors={fieldErrors}
          />
        ) : settingKey === 'home.engagement' ? (
          <HomeEngagementForm
            data={formData as HomeEngagementFormData}
            onChange={updateFormData}
            fieldErrors={fieldErrors}
          />
        ) : settingKey === 'company.story' ? (
          <CompanyStoryForm
            data={formData as CompanyStoryFormData}
            onChange={updateFormData}
            fieldErrors={fieldErrors}
          />
        ) : (
          <div className="p-4 text-slate text-sm">Form editor for {settingKey}</div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
          <Button
            variant="secondary"
            onClick={handleNavigateBack}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSaving}
          >
            {isCreateMode ? 'Create' : 'Save'}
          </Button>
        </div>
      </form>
    </div>
  );
}
