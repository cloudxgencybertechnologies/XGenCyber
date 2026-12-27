import React, { useState, useEffect } from 'react';
import {
  hasBracketPlaceholder,
  type GalleryItem,
  type GalleryCategory,
} from '@site/shared';
import { Modal, Button, Alert } from '../../components/common/index.js';
import {
  createGalleryItem,
  updateGalleryItem,
  uploadGalleryItemImage,
  deleteGalleryItemImage,
  ApiError,
} from '../../api/client.js';
import { GalleryModalFields } from './GalleryModalFields.js';

interface GalleryModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (item: GalleryItem) => void;
  item?: GalleryItem | null;
}

const ALLOWED_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];
const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

export function GalleryModal({ open, onClose, onSaved, item }: GalleryModalProps): React.JSX.Element {
  const isEdit = Boolean(item);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [altText, setAltText] = useState('');
  const [category, setCategory] = useState<GalleryCategory>('company-events');
  const [itemDate, setItemDate] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [showsPeople, setShowsPeople] = useState(false);
  const [peoplePermissionConfirmed, setPeoplePermissionConfirmed] = useState(false);
  const [peoplePermissionNote, setPeoplePermissionNote] = useState('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(item?.title || '');
    setCaption(item?.caption || '');
    setAltText(item?.altText || item?.image?.alt || '');
    setCategory(item?.category || 'company-events');
    setItemDate(item?.itemDate || '');
    setSortOrder(item?.sortOrder ?? 0);
    setShowsPeople(item?.showsPeople ?? false);
    setPeoplePermissionConfirmed(item?.peoplePermissionConfirmed ?? false);
    setPeoplePermissionNote(item?.peoplePermissionNote || '');
    setSelectedFile(null);
    setImagePreview(item?.image && item.status === 'published' ? `/api/v1/public/gallery/${item.id}/image` : null);
    setError(null);
  }, [item, open]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      setImagePreview(null);
      return;
    }
    const ext = `.${file.name.split('.').pop()?.toLowerCase()}`;
    if (!ALLOWED_EXTS.includes(ext)) {
      setError(`Invalid file type. Allowed: ${ALLOWED_EXTS.join(', ')}`);
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('Image exceeds the 2 MB limit.');
      return;
    }
    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImagePreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = async () => {
    if (selectedFile) {
      setSelectedFile(null);
      setImagePreview(item?.image && item.status === 'published' ? `/api/v1/public/gallery/${item.id}/image` : null);
      return;
    }
    if (!item?.id || !item.image) return;
    setLoading(true);
    setError(null);
    try {
      const updated = await deleteGalleryItemImage(item.id);
      setImagePreview(null);
      onSaved(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to remove image.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const t = title.trim();
    if (t.length < 3 || t.length > 80) {
      setError('Title must be between 3 and 80 characters.');
      return;
    }
    if (hasBracketPlaceholder(t) || (caption && hasBracketPlaceholder(caption)) || (altText && hasBracketPlaceholder(altText))) {
      setError('Bracket placeholders are strictly forbidden.');
      return;
    }
    if (showsPeople && !peoplePermissionConfirmed && item?.status === 'published') {
      setError('Written permission must be confirmed for published items showing people.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        title: t,
        caption: caption.trim() || null,
        altText: altText.trim() || null,
        category,
        itemDate: itemDate.trim() || null,
        sortOrder,
        showsPeople,
        peoplePermissionConfirmed,
        peoplePermissionNote: peoplePermissionNote.trim() || null,
      };

      let savedItem = isEdit && item
        ? await updateGalleryItem(item.id, payload)
        : await createGalleryItem(payload);

      if (selectedFile) {
        savedItem = await uploadGalleryItemImage(savedItem.id, selectedFile, altText.trim() || t);
      }
      onSaved(savedItem);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save gallery item.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={isEdit ? 'Edit Gallery Photo' : 'Add Gallery Photo'}
      className="w-full max-w-2xl max-h-[90vh] flex flex-col"
    >
      <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
        <div className="flex-1 overflow-y-auto space-y-4 pr-1 -mr-1">
          {error && <Alert variant="danger">{error}</Alert>}

          <GalleryModalFields
            title={title}
            setTitle={setTitle}
            caption={caption}
            setCaption={setCaption}
            category={category}
            setCategory={setCategory}
            itemDate={itemDate}
            setItemDate={setItemDate}
            altText={altText}
            setAltText={setAltText}
            showsPeople={showsPeople}
            setShowsPeople={setShowsPeople}
            peoplePermissionConfirmed={peoplePermissionConfirmed}
            setPeoplePermissionConfirmed={setPeoplePermissionConfirmed}
            peoplePermissionNote={peoplePermissionNote}
            setPeoplePermissionNote={setPeoplePermissionNote}
            selectedFile={selectedFile}
            imagePreview={imagePreview}
            item={item}
            loading={loading}
            handleFileChange={handleFileChange}
            handleRemoveImage={handleRemoveImage}
          />
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t border-border shrink-0 mt-3">
          <Button variant="secondary" onClick={onClose} disabled={loading} type="button">
            Cancel
          </Button>
          <Button variant="primary" type="submit" isLoading={loading}>
            {isEdit ? 'Save Changes' : 'Create Photo'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
