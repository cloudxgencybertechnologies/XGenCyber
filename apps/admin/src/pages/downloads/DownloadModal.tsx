import React, { useState } from 'react';
import {
  DownloadCategories,
  type Download,
  type DownloadCategory,
} from '@site/shared';
import {
  Modal,
  TextField,
  Textarea,
  Select,
  Button,
  Alert,
} from '../../components/common/index.js';
import {
  createDownload,
  updateDownload,
  ApiError,
} from '../../api/client.js';

interface DownloadModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (download: Download) => void;
  download?: Download | null;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function DownloadModal({
  open,
  onClose,
  onSaved,
  download,
}: DownloadModalProps): React.JSX.Element {
  const isEdit = Boolean(download);
  const [title, setTitle] = useState(download?.title ?? '');
  const [slug, setSlug] = useState(download?.slug ?? '');
  const [slugModified, setSlugModified] = useState(isEdit);
  const [description, setDescription] = useState(download?.description ?? '');
  const [category, setCategory] = useState<DownloadCategory>(
    download?.category ?? 'guide',
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTitle = e.target.value;
    setTitle(nextTitle);
    if (!slugModified && !isEdit) {
      setSlug(slugify(nextTitle));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanTitle = title.trim();
    const cleanSlug = slug.trim();
    const cleanDesc = description.trim();

    if (!cleanTitle) {
      setError('Title is required.');
      return;
    }
    if (cleanTitle.length > 120) {
      setError('Title must be at most 120 characters.');
      return;
    }
    if (/\[.*?\]/.test(cleanTitle)) {
      setError('Bracket placeholders are not allowed in the title.');
      return;
    }

    if (!cleanSlug) {
      setError('Slug is required.');
      return;
    }

    if (!cleanDesc) {
      setError('Description is required.');
      return;
    }
    if (cleanDesc.length > 300) {
      setError('Description must be at most 300 characters.');
      return;
    }
    if (/\[.*?\]/.test(cleanDesc)) {
      setError('Bracket placeholders are not allowed in the description.');
      return;
    }

    setLoading(true);
    try {
      if (isEdit && download) {
        const updated = await updateDownload(download.id, {
          title: cleanTitle,
          slug: cleanSlug,
          description: cleanDesc,
          category,
        });
        onSaved(updated);
      } else {
        const created = await createDownload({
          title: cleanTitle,
          slug: cleanSlug,
          description: cleanDesc,
          category,
        });
        onSaved(created);
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('An unexpected error occurred while saving.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={isEdit ? 'Edit Download' : 'New Download'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert variant="danger">{error}</Alert>}

        <TextField
          label="Title"
          id="download-title"
          value={title}
          onChange={handleTitleChange}
          maxLength={120}
          required
        />

        <TextField
          label="Slug (kebab-case)"
          id="download-slug"
          value={slug}
          onChange={(e) => {
            setSlugModified(true);
            setSlug(e.target.value);
          }}
          helperText="Unique URL identifier for this download."
          required
        />

        <Select
          label="Category"
          id="download-category"
          value={category}
          onChange={(e) => setCategory(e.target.value as DownloadCategory)}
          options={DownloadCategories.map((c) => ({
            value: c,
            label: c.charAt(0).toUpperCase() + c.slice(1),
          }))}
        />

        <Textarea
          label="Description"
          id="download-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={300}
          helperText={`${description.length}/300 characters`}
          rows={3}
          required
        />

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" isLoading={loading}>
            {isEdit ? 'Save Changes' : 'Create Download'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
