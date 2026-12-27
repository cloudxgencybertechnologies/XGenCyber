import React, { useState, useEffect } from 'react';
import { UpdateServiceGroupSchema, ErrorCodes, type UpdateServiceGroup } from '@site/shared';
import { updateGroup, ApiError, type ServiceGroup } from '../../api/client.js';
import { Modal, TextField, Button, Alert } from '../../components/common/index.js';

interface FieldErrors {
  name?: string;
  slug?: string;
  order?: string;
}

export interface EditGroupModalProps {
  group: ServiceGroup | null;
  onClose: () => void;
  onSuccess: (updatedName: string) => void;
  onReload: () => void;
}

export function EditGroupModal({
  group,
  onClose,
  onSuccess,
  onReload,
}: EditGroupModalProps): React.JSX.Element {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [order, setOrder] = useState<number>(0);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorAlert, setErrorAlert] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  useEffect(() => {
    if (group) {
      setName(group.name);
      setSlug(group.slug);
      setOrder(group.order);
      setErrors({});
      setErrorAlert(null);
      setConflict(false);
    }
  }, [group]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!group) return;

    setErrors({});
    setErrorAlert(null);

    const payload: UpdateServiceGroup = {
      name: name.trim(),
      slug: slug.trim(),
      order: Number(order),
    };

    const clientValidation = UpdateServiceGroupSchema.safeParse(payload);
    if (!clientValidation.success) {
      const errMap: FieldErrors = {};
      const formatted = clientValidation.error.format();
      if (formatted.name?._errors[0]) errMap.name = formatted.name._errors[0];
      if (formatted.slug?._errors[0]) errMap.slug = formatted.slug._errors[0];
      if (formatted.order?._errors[0]) errMap.order = formatted.order._errors[0];
      setErrors(errMap);
      return;
    }

    setSubmitting(true);
    try {
      await updateGroup(group.id, group.revision, payload);
      onSuccess(payload.name ?? group.name);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 409 || err.code === ErrorCodes.CONFLICT) {
          setConflict(true);
          setErrorAlert('This group was changed by someone else. Reload.');
          return;
        }
        if (err.status === 400 && err.details) {
          const detailsObj = err.details as Record<string, { _errors?: string[] } | undefined>;
          const errMap: FieldErrors = {};
          if (detailsObj.name?._errors?.[0]) errMap.name = detailsObj.name._errors[0];
          if (detailsObj.slug?._errors?.[0]) errMap.slug = detailsObj.slug._errors[0];
          if (detailsObj.order?._errors?.[0]) errMap.order = detailsObj.order._errors[0];
          setErrors(errMap);
        }
        setErrorAlert(err.message || 'Failed to update service group.');
      } else {
        setErrorAlert('An unexpected error occurred.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConflictReload = () => {
    setConflict(false);
    setErrorAlert(null);
    onClose();
    onReload();
  };

  return (
    <Modal
      isOpen={Boolean(group)}
      onClose={() => !submitting && onClose()}
      title="Edit Service Group"
      id="edit-group"
    >
      {conflict ? (
        <div className="space-y-4">
          <Alert variant="danger">
            This group was changed by someone else. Reload.
          </Alert>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={handleConflictReload}>
              Reload
            </Button>
          </div>
        </div>
      ) : (
        <>
          {errorAlert && <Alert variant="danger">{errorAlert}</Alert>}

          <form onSubmit={handleSubmit} className="space-y-4">
            <TextField
              id="edit-group-name"
              label="Group Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={errors.name}
              required
            />

            <TextField
              id="edit-group-slug"
              label="Slug"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              error={errors.slug}
              required
            />

            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-group-order" className="text-sm font-medium text-ink">
                Display Order
              </label>
              <input
                id="edit-group-order"
                type="number"
                value={order}
                onChange={(e) => setOrder(parseInt(e.target.value, 10) || 0)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white text-ink border border-border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue"
              />
              {errors.order && (
                <p className="text-xs text-danger-text">{errors.order}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
              <Button
                type="button"
                variant="secondary"
                disabled={submitting}
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" isLoading={submitting}>
                Save changes
              </Button>
            </div>
          </form>
        </>
      )}
    </Modal>
  );
}
