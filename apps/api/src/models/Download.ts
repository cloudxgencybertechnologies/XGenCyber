import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  DownloadCategories,
  DownloadStatuses,
  AllowedDownloadExtensions,
  type DownloadCategory,
  type DownloadStatus,
  type AllowedDownloadExtension,
} from '@site/shared';

export interface IDownloadFile {
  storedName: string;
  originalName: string;
  ext: AllowedDownloadExtension;
  mime: string;
  sizeBytes: number;
  sha256: string;
}

export interface IDownload {
  slug: string;
  title: string;
  description: string;
  category: DownloadCategory;
  status: DownloadStatus;
  file?: IDownloadFile | null;
  createdAt: Date;
  updatedAt: Date;
}

export type DownloadDocument = Document<unknown, object, IDownload> & IDownload;

export const DownloadFileSchema = new Schema<IDownloadFile>(
  {
    storedName: { type: String, required: true, trim: true },
    originalName: { type: String, required: true, trim: true },
    ext: { type: String, required: true, enum: AllowedDownloadExtensions },
    mime: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    sha256: { type: String, required: true, trim: true },
  },
  { _id: false },
);

export const DownloadSchema = new Schema<IDownload>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    category: {
      type: String,
      required: true,
      enum: DownloadCategories,
    },
    status: {
      type: String,
      required: true,
      enum: DownloadStatuses,
      default: 'draft',
    },
    file: {
      type: DownloadFileSchema,
      default: null,
    },
  },
  {
    timestamps: true,
    strict: true,
  },
);

// Indexes
DownloadSchema.index({ status: 1 });
DownloadSchema.index({ category: 1 });
DownloadSchema.index({ createdAt: -1 });

export const Download: Model<IDownload> =
  mongoose.models.Download || mongoose.model<IDownload>('Download', DownloadSchema);
