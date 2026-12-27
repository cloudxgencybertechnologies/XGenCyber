import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  GalleryCategories,
  GalleryStatuses,
  AllowedGalleryExtensions,
  type GalleryCategory,
  type GalleryStatus,
  type AllowedGalleryExtension,
} from '@site/shared';

export interface IGalleryItemImage {
  storedName: string;
  ext: AllowedGalleryExtension;
  mime: string;
  sizeBytes: number;
  sha256: string;
  width: number;
  height: number;
  alt: string;
}

export interface IGalleryItem {
  title: string;
  caption?: string | null;
  altText?: string | null;
  category: GalleryCategory;
  itemDate?: string | null;
  sortOrder: number;
  status: GalleryStatus;
  image?: IGalleryItemImage | null;
  showsPeople: boolean;
  peoplePermissionConfirmed: boolean;
  peoplePermissionNote?: string | null;
  publishedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type GalleryItemDocument = Document<unknown, object, IGalleryItem> & IGalleryItem;

export const GalleryItemImageSchema = new Schema<IGalleryItemImage>(
  {
    storedName: { type: String, required: true, trim: true },
    ext: { type: String, required: true, enum: AllowedGalleryExtensions },
    mime: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    sha256: { type: String, required: true, trim: true },
    width: { type: Number, required: true, min: 1 },
    height: { type: Number, required: true, min: 1 },
    alt: { type: String, required: true, trim: true, maxlength: 160 },
  },
  { _id: false },
);

export const GalleryItemSchema = new Schema<IGalleryItem>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 80,
    },
    caption: {
      type: String,
      trim: true,
      maxlength: 200,
      default: null,
    },
    altText: {
      type: String,
      trim: true,
      maxlength: 160,
      default: null,
    },
    category: {
      type: String,
      required: true,
      enum: GalleryCategories,
    },
    itemDate: {
      type: String,
      trim: true,
      default: null,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      required: true,
      enum: GalleryStatuses,
      default: 'draft',
    },
    image: {
      type: GalleryItemImageSchema,
      default: null,
    },
    showsPeople: {
      type: Boolean,
      default: false,
    },
    peoplePermissionConfirmed: {
      type: Boolean,
      default: false,
    },
    peoplePermissionNote: {
      type: String,
      trim: true,
      maxlength: 300,
      default: null,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    strict: true,
  },
);

GalleryItemSchema.index({ status: 1, sortOrder: 1, itemDate: -1, createdAt: -1 });
GalleryItemSchema.index({ category: 1, status: 1, sortOrder: 1 });

export const GalleryItem: Model<IGalleryItem> =
  mongoose.models.GalleryItem || mongoose.model<IGalleryItem>('GalleryItem', GalleryItemSchema);

