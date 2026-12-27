import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  BlogCategories,
  PostStatuses,
  AllowedCoverExtensions,
  type BlogCategory,
  type PostStatus,
  type AllowedCoverExtension,
} from '@site/shared';

export interface IPostCoverImage {
  storedName: string;
  ext: AllowedCoverExtension;
  mime: string;
  sizeBytes: number;
  sha256: string;
  alt: string;
}

export interface IPost {
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  category: BlogCategory;
  tags: string[];
  authorName: string;
  coverImage?: IPostCoverImage | null;
  status: PostStatus;
  publishedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type PostDocument = Document<unknown, object, IPost> & IPost;

export const PostCoverImageSchema = new Schema<IPostCoverImage>(
  {
    storedName: { type: String, required: true, trim: true },
    ext: { type: String, required: true, enum: AllowedCoverExtensions },
    mime: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    sha256: { type: String, required: true, trim: true },
    alt: { type: String, required: true, trim: true, maxlength: 160 },
  },
  { _id: false },
);

export const PostSchema = new Schema<IPost>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 80,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    excerpt: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    body: {
      type: String,
      required: true,
      maxlength: 60000,
    },
    category: {
      type: String,
      required: true,
      enum: BlogCategories,
    },
    tags: {
      type: [String],
      default: [],
    },
    authorName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    coverImage: {
      type: PostCoverImageSchema,
      default: null,
    },
    status: {
      type: String,
      required: true,
      enum: PostStatuses,
      default: 'draft',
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

// Indexes
PostSchema.index({ status: 1, publishedAt: -1 });
PostSchema.index({ status: 1, category: 1, publishedAt: -1 });
PostSchema.index({ status: 1, tags: 1, publishedAt: -1 });

export const Post: Model<IPost> =
  mongoose.models.Post || mongoose.model<IPost>('Post', PostSchema);

