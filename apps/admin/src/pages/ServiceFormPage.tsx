import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { Alert, Button } from '../components/common/index.js';
import {
  BasicsSection,
  OverviewSection,
  BenefitsSection,
  MethodologySection,
  WhyPartnerSection,
  AudienceSection,
  DeliverablesSection,
  ProcessStepsSection,
  StandardsSection,
  FaqsSection,
  RelatedServicesSection,
  SeoSection,
  FormDialogs,
  ServiceFormHeader,
} from './service-form/index.js';
import { useServiceForm } from './service-form/useServiceForm.js';

interface ServiceFormPageProps {
  mode: 'create' | 'edit';
}

export function ServiceFormPage({ mode }: ServiceFormPageProps): React.JSX.Element {
  const { id } = useParams<{ id: string }>();
  const {
    navigate,
    formData,
    currentService,
    groups,
    otherServices,
    revision,
    isLoading,
    isSaving,
    isPublishing,
    isInvalidId,
    isNotFound,
    loadError,
    statusMessage,
    isDirty,
    setIsDirty,
    showConflictDialog,
    setShowConflictDialog,
    showLeaveConfirm,
    setShowLeaveConfirm,
    showReloadConfirm,
    setShowReloadConfirm,
    fieldErrors,
    errorSummary,
    unmappedErrors,
    publishErrors,
    updateFormField,
    handleTitleChange,
    handleSlugChange,
    handleCategoryChange,
    focusField,
    handleSave,
    handlePublish,
    handleUnpublish,
    handleReloadLatest,
  } = useServiceForm(mode, id);

  if (isInvalidId || isNotFound) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <Alert variant="danger">
          <strong className="block font-semibold mb-1">Service Not Found</strong>
          {isInvalidId ? 'The requested service identifier is invalid.' : 'The requested service could not be found.'}
        </Alert>
        <Link to="/services" className="inline-flex items-center text-sm font-medium text-blue hover:text-blue-hover min-h-[44px]">
          &larr; Back to services
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4" aria-busy="true">
        <div className="h-8 w-48 bg-cream rounded animate-pulse" />
        <div className="h-64 bg-white rounded border border-border animate-pulse" />
      </div>
    );
  }

  const isSlugLocked = mode === 'edit' && currentService?.publishedAt !== null && currentService?.publishedAt !== undefined;
  const filteredGroups = groups.filter((g) => g.category === formData.category);
  const publicSiteUrl = (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined) || undefined;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <ServiceFormHeader
        mode={mode}
        title={currentService?.title || formData.title}
        currentServiceStatus={currentService?.status}
        revision={revision}
        publicSiteUrl={publicSiteUrl}
        currentServiceSlug={currentService?.slug}
        isSaving={isSaving}
        isPublishing={isPublishing}
        statusMessage={statusMessage}
        loadError={loadError}
        publishErrors={publishErrors}
        unmappedErrors={unmappedErrors}
        errorSummary={errorSummary}
        onNavigateBack={() => { if (isDirty) setShowLeaveConfirm(true); else navigate('/services'); }}
        onPublish={handlePublish}
        onUnpublish={handleUnpublish}
        onSave={() => void handleSave()}
        onFocusField={focusField}
      />

      <FormDialogs
        showConflictDialog={showConflictDialog}
        setShowConflictDialog={setShowConflictDialog}
        showLeaveConfirm={showLeaveConfirm}
        setShowLeaveConfirm={setShowLeaveConfirm}
        showReloadConfirm={showReloadConfirm}
        setShowReloadConfirm={setShowReloadConfirm}
        isDirty={isDirty}
        setIsDirty={setIsDirty}
        onReloadLatest={handleReloadLatest}
        onNavigateLeave={() => navigate('/services')}
      />

      <form onSubmit={(e) => { e.preventDefault(); void handleSave(); }} className="space-y-8" noValidate>
        <BasicsSection
          formData={formData}
          mode={mode}
          isSlugLocked={isSlugLocked}
          filteredGroups={filteredGroups}
          fieldErrors={fieldErrors}
          onTitleChange={handleTitleChange}
          onSlugChange={handleSlugChange}
          onCategoryChange={handleCategoryChange}
          onFieldChange={updateFormField}
        />

        <OverviewSection
          items={formData.overview}
          errorMessage={fieldErrors['overview']}
          fieldErrors={fieldErrors}
          onChange={(items) => updateFormField('overview', items)}
        />

        <BenefitsSection
          intro={formData.benefitsIntro}
          items={formData.benefits}
          errorMessage={fieldErrors['benefits']}
          fieldErrors={fieldErrors}
          onIntroChange={(val) => updateFormField('benefitsIntro', val)}
          onChange={(items) => updateFormField('benefits', items)}
        />

        <MethodologySection
          items={formData.methodology}
          errorMessage={fieldErrors['methodology']}
          fieldErrors={fieldErrors}
          onChange={(items) => updateFormField('methodology', items)}
        />

        <WhyPartnerSection
          intro={formData.whyPartnerIntro}
          reasons={formData.whyPartnerReasons}
          errorMessage={fieldErrors['whyPartner']}
          fieldErrors={fieldErrors}
          onIntroChange={(val) => updateFormField('whyPartnerIntro', val)}
          onChange={(items) => updateFormField('whyPartnerReasons', items)}
        />

        <DeliverablesSection
          items={formData.deliverables}
          errorMessage={fieldErrors['deliverables']}
          fieldErrors={fieldErrors}
          onChange={(items) => updateFormField('deliverables', items)}
        />

        <AudienceSection
          items={formData.audience}
          errorMessage={fieldErrors['audience']}
          fieldErrors={fieldErrors}
          onChange={(items) => updateFormField('audience', items)}
        />

        <ProcessStepsSection
          items={formData.processSteps}
          errorMessage={fieldErrors['processSteps']}
          fieldErrors={fieldErrors}
          onChange={(items) => updateFormField('processSteps', items)}
        />

        <StandardsSection
          items={formData.standards}
          errorMessage={fieldErrors['standards']}
          fieldErrors={fieldErrors}
          onChange={(items) => updateFormField('standards', items)}
        />

        <FaqsSection
          items={formData.faqs}
          errorMessage={fieldErrors['faqs']}
          fieldErrors={fieldErrors}
          onChange={(items) => updateFormField('faqs', items)}
        />

        <RelatedServicesSection
          otherServices={otherServices}
          selectedIds={formData.relatedServices}
          errorMessage={fieldErrors['relatedServices']}
          onChange={(ids) => updateFormField('relatedServices', ids)}
        />

        <SeoSection
          seoTitle={formData.seoTitle}
          seoDescription={formData.seoDescription}
          fieldErrors={fieldErrors}
          onFieldChange={(field, val) => updateFormField(field, val)}
        />

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
          <button
            type="button"
            onClick={() => { if (isDirty) setShowLeaveConfirm(true); else navigate('/services'); }}
            className="text-sm font-medium text-slate hover:text-ink min-h-[44px] inline-flex items-center px-4"
          >
            Cancel
          </button>
          <Button
            type="submit"
            variant="primary"
            disabled={isSaving || isPublishing}
            className="min-h-[44px] text-sm px-5"
          >
            {isSaving ? 'Saving...' : mode === 'create' ? 'Create Service' : 'Save'}
          </Button>
        </div>
      </form>
    </div>
  );
}
