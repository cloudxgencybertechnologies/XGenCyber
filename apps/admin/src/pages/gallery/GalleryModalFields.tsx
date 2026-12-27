import React from 'react';
import {
  GalleryCategories,
  GalleryCategoryLabels,
  type GalleryItem,
  type GalleryCategory,
} from '@site/shared';
import { TextField, Textarea, Select } from '../../components/common/index.js';

export interface GalleryModalFieldsProps {
  title: string;
  setTitle: (val: string) => void;
  caption: string;
  setCaption: (val: string) => void;
  category: GalleryCategory;
  setCategory: (val: GalleryCategory) => void;
  itemDate: string;
  setItemDate: (val: string) => void;
  altText: string;
  setAltText: (val: string) => void;
  showsPeople: boolean;
  setShowsPeople: (val: boolean) => void;
  peoplePermissionConfirmed: boolean;
  setPeoplePermissionConfirmed: (val: boolean) => void;
  peoplePermissionNote: string;
  setPeoplePermissionNote: (val: string) => void;
  selectedFile: File | null;
  imagePreview: string | null;
  item?: GalleryItem | null;
  loading: boolean;
  handleFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleRemoveImage: () => void;
}

export function GalleryModalFields({
  title,
  setTitle,
  caption,
  setCaption,
  category,
  setCategory,
  itemDate,
  setItemDate,
  altText,
  setAltText,
  showsPeople,
  setShowsPeople,
  peoplePermissionConfirmed,
  setPeoplePermissionConfirmed,
  peoplePermissionNote,
  setPeoplePermissionNote,
  selectedFile,
  imagePreview,
  item,
  loading,
  handleFileChange,
  handleRemoveImage,
}: GalleryModalFieldsProps): React.JSX.Element {
  const categoryOptions = GalleryCategories.map((c) => ({
    value: c,
    label: GalleryCategoryLabels[c] || c,
  }));

  return (
    <>
      <TextField
        id="gallery-title"
        label="Title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        required
        maxLength={80}
        helperText="Brief descriptive title (3-80 chars)."
      />

      <Textarea
        id="gallery-caption"
        label="Caption (Optional)"
        value={caption}
        onChange={(e) => setCaption(e.target.value)}
        rows={2}
        maxLength={200}
        helperText="Context or description displayed in the lightbox (up to 200 chars)."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Select
          id="gallery-category"
          label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value as GalleryCategory)}
          options={categoryOptions}
        />
        <TextField
          id="gallery-date"
          label="Photo Date (YYYY-MM-DD)"
          type="date"
          value={itemDate}
          onChange={(e) => setItemDate(e.target.value)}
        />
      </div>

      {/* Image Attachment & Preview */}
      <div className="border border-border rounded-lg p-3 sm:p-4 bg-cream/20 space-y-3">
        <span className="block text-xs font-semibold uppercase text-slate">Photo File</span>
        {imagePreview || item?.image ? (
          <div className="flex items-center gap-4">
            <div className="h-16 w-24 rounded border border-border overflow-hidden bg-cream shrink-0 flex items-center justify-center">
              {imagePreview ? (
                <img src={imagePreview} alt="Preview" className="h-full w-full object-cover" />
              ) : (
                <span className="text-[10px] text-blue font-semibold uppercase">Photo Set</span>
              )}
            </div>
            <div className="flex-1 text-xs">
              {selectedFile ? (
                <p className="font-semibold text-ink">{selectedFile.name} (Ready to upload)</p>
              ) : item?.image ? (
                <p className="text-slate font-mono">
                  {item.image.width}×{item.image.height}px · {(item.image.sizeBytes / 1024).toFixed(0)}KB
                </p>
              ) : null}
              <button
                type="button"
                onClick={handleRemoveImage}
                disabled={loading}
                className="mt-1 text-danger-text hover:underline font-medium text-xs"
              >
                Remove image
              </button>
            </div>
          </div>
        ) : (
          <input
            id="gallery-file-input"
            type="file"
            accept=".png,.jpg,.jpeg,.webp"
            onChange={handleFileChange}
            disabled={loading}
            className="text-xs text-slate file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-medium file:bg-navy file:text-cream hover:file:bg-navy/90"
          />
        )}
        <TextField
          id="gallery-altText"
          label="Alt Text (Required to publish)"
          value={altText}
          onChange={(e) => setAltText(e.target.value)}
          maxLength={160}
          helperText="Accessible description for screen readers (10-160 chars)."
        />
      </div>

      {/* People & Permission confirmation */}
      <div className="border border-border rounded-lg p-3 sm:p-4 bg-white space-y-3">
        <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-ink">
          <input
            id="gallery-shows-people"
            type="checkbox"
            checked={showsPeople}
            onChange={(e) => setShowsPeople(e.target.checked)}
            className="rounded border-border text-blue focus:ring-blue"
          />
          <span>This photo shows identifiable people</span>
        </label>

        {showsPeople && (
          <div className="pl-6 space-y-2.5 pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-ink">
              <input
                id="gallery-people-confirmed"
                type="checkbox"
                checked={peoplePermissionConfirmed}
                onChange={(e) => setPeoplePermissionConfirmed(e.target.checked)}
                className="rounded border-border text-blue focus:ring-blue"
              />
              <span>Written consent / permission confirmed (Mandatory to publish)</span>
            </label>
            <TextField
              id="gallery-permissionNote"
              label="Permission Archive Note (Internal Only)"
              value={peoplePermissionNote}
              onChange={(e) => setPeoplePermissionNote(e.target.value)}
              maxLength={300}
              placeholder="e.g. Consent forms signed at 2026 Summit (HR Doc #821)"
              helperText="Internal reference only. Never disclosed to public API or web pages."
            />
          </div>
        )}
      </div>
    </>
  );
}
