import React, { useState, useEffect } from 'react';
import { CreateServiceGroupSchema, Categories, type CreateServiceGroup } from '@site/shared';
import { createGroup, ApiError } from '../../api/client.js';
import { Modal, TextField, Button, Alert } from '../../components/common/index.js';

interface FieldErrors {
  name?: string;
  slug?: string;
  category?: string;
  order?: string;
}

export interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialOrder: number;
  onSuccess: (createdName: string) => void;
}

export function CreateGroupModal({
  isOpen,
  onClose,
  initialOrder,
  onSuccess,
}: CreateGroupModalProps): React.JSX.Element {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState<'security' | 'ai'>('security');
  const [order, setOrder] = useState<number>(initialOrder);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorAlert, setErrorAlert] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setSlug('');
      setCategory('security');
      setOrder(initialOrder);
      setErrors({});
      setErrorAlert(null);
    }
  }, [isOpen, initialOrder]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setErrorAlert(null);

    const payload: CreateServiceGroup = {
      name: name.trim(),
      slug: slug.trim(),
      category,
      order: Number(order) || 0,
    };

    const clientValidation = CreateServiceGroupSchema.safeParse(payload);
    if (!clientValidation.success) {
      const errMap: FieldErrors = {};
      const formatted = clientValidation.error.format();
      if (formatted.name?._errors[0]) errMap.name = formatted.name._errors[0];
      if (formatted.slug?._errors[0]) errMap.slug = formatted.slug._errors[0];
      if (formatted.category?._errors[0]) errMap.category = formatted.category._errors[0];
      if (formatted.order?._errors[0]) errMap.order = formatted.order._errors[0];
      setErrors(errMap);
      return;
    }

    setSubmitting(true);
    try {
      await createGroup(payload);
      onSuccess(payload.name);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 400 && err.details) {
          const detailsObj = err.details as Record<string, { _errors?: string[] } | undefined>;
          const errMap: FieldErrors = {};
          if (detailsObj.name?._errors?.[0]) errMap.name = detailsObj.name._errors[0];
          if (detailsObj.slug?._errors?.[0]) errMap.slug = detailsObj.slug._errors[0];
          if (detailsObj.category?._errors?.[0]) errMap.category = detailsObj.category._errors[0];
          if (detailsObj.order?._errors?.[0]) errMap.order = detailsObj.order._errors[0];
          setErrors(errMap);
        }
        setErrorAlert(err.message || 'Failed to create service group.');
      } else {
        setErrorAlert('An unexpected error occurred.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !submitting && onClose()}
      title="Create Service Group"
      id="create-group"
    >
      {errorAlert && <Alert variant="danger">{errorAlert}</Alert>}

      <form onSubmit={handleSubmit} className="space-y-4">
        <TextField
          id="create-group-name"
          label="Group Name"
          placeholder="e.g. Cloud Security"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
          required
        />

        <TextField
          id="create-group-slug"
          label="Slug"
          placeholder="e.g. cloud-security"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          error={errors.slug}
          required
        />

        <div className="flex flex-col gap-1.5">
          <label htmlFor="create-group-category" className="text-sm font-medium text-ink">
            Category
          </label>
          <select
            id="create-group-category"
            value={category}
            onChange={(e) =>
              setCategory(e.target.value as 'security' | 'ai')
            }
            className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white text-ink border border-border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue"
          >
            {Categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'security' ? 'Security Services' : 'AI Solutions'}
              </option>
            ))}
          </select>
          {errors.category && (
            <p className="text-xs text-danger-text">{errors.category}</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="create-group-order" className="text-sm font-medium text-ink">
            Display Order
          </label>
          <input
            id="create-group-order"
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
            Create group
          </Button>
        </div>
      </form>
    </Modal>
  );
}
