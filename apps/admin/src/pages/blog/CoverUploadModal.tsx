import React, { useState } from 'react';
import type { Post } from '@site/shared';
import { uploadPostCover, deletePostCover, ApiError } from '../../api/client.js';
import { Modal, Button, Alert } from '../../components/common/index.js';

export interface CoverUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  post: Post | null;
  onSuccess: () => void;
}

const ALLOWED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];
const MAX_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

export function CoverUploadModal({
  isOpen,
  onClose,
  post,
  onSuccess,
}: CoverUploadModalProps): React.JSX.Element | null {
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState(post?.coverImage?.alt || '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen || !post) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const selected = e.target.files?.[0];
    if (!selected) {
      setFile(null);
      return;
    }

    const ext = `.${selected.name.split('.').pop()?.toLowerCase()}`;
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError(`Invalid file type. Only ${ALLOWED_EXTENSIONS.join(', ')} are allowed.`);
      setFile(null);
      return;
    }

    if (selected.size > MAX_SIZE_BYTES) {
      setError('File size exceeds the 2 MB limit.');
      setFile(null);
      return;
    }

    setFile(selected);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Please select an image file to upload.');
      return;
    }

    const trimmedAlt = alt.trim();
    if (!trimmedAlt) {
      setError('Alt text is required for cover images.');
      return;
    }
    if (trimmedAlt.length > 160) {
      setError('Alt text cannot exceed 160 characters.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await uploadPostCover(post.id, file, trimmedAlt);
      onSuccess();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to upload cover image.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveCover = async () => {
    setLoading(true);
    setError(null);
    try {
      await deletePostCover(post.id);
      onSuccess();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to remove cover image.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Cover Image — ${post.title}`}>
      <form onSubmit={handleUpload} className="space-y-4">
        {error ? <Alert variant="danger">{error}</Alert> : null}

        {post.coverImage ? (
          <div className="rounded-lg border border-border bg-cream-dark p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate">Current Cover</p>
            <p className="mt-1 text-sm text-ink truncate">Alt: {post.coverImage.alt}</p>
            <div className="mt-2">
              <Button
                type="button"
                variant="danger"
                onClick={handleRemoveCover}
                disabled={loading}
              >
                Remove Current Cover
              </Button>
            </div>
          </div>
        ) : null}

        <div>
          <label htmlFor="cover-file" className="block text-sm font-medium text-ink">
            Select Cover Image
          </label>
          <input
            id="cover-file"
            type="file"
            accept=".png,.jpg,.jpeg,.webp"
            onChange={handleFileChange}
            className="mt-1 block w-full text-sm text-slate file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue/10 file:text-blue hover:file:bg-blue/20"
          />
          <p className="mt-1 text-xs text-slate">Supported formats: PNG, JPG, JPEG, WebP. Maximum size: 2 MB.</p>
        </div>

        <div>
          <label htmlFor="cover-alt" className="block text-sm font-medium text-ink">
            Alt Text (required for accessibility)
          </label>
          <input
            id="cover-alt"
            type="text"
            value={alt}
            maxLength={160}
            onChange={(e) => setAlt(e.target.value)}
            placeholder="Descriptive explanation of the cover illustration"
            className="mt-1 block w-full rounded-md border border-border px-3 py-2 text-sm text-ink focus:border-blue focus:outline-none focus:ring-1 focus:ring-blue"
          />
          <p className="mt-1 text-xs text-slate">{alt.length} / 160 characters</p>
        </div>

        <div className="flex justify-end gap-3 pt-2 border-t border-border">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={loading || !file || !alt.trim()}>
            {loading ? 'Uploading...' : 'Save Cover'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
