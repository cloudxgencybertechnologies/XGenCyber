import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  NewsCategories,
  NewsSeverities,
  NewsStatuses,
  type NewsCategory,
  type NewsSeverity,
  type NewsStatus,
} from '@site/shared';

export interface INewsItem {
  slug: string;
  title: string;
  summary: string;
  category: NewsCategory;
  severity?: NewsSeverity | null;
  sourceName: string;
  sourceUrl: string;
  itemDate: Date;
  status: NewsStatus;
  publishedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewsItemDocument = Document<unknown, object, INewsItem> & INewsItem;

export const NewsItemSchema = new Schema<INewsItem>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 120,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    category: {
      type: String,
      required: true,
      enum: NewsCategories,
    },
    severity: {
      type: String,
      enum: [...NewsSeverities, null],
      default: null,
    },
    sourceName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    sourceUrl: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 500,
    },
    itemDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    status: {
      type: String,
      required: true,
      enum: NewsStatuses,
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

// Compound and lookup indexes
NewsItemSchema.index({ status: 1, itemDate: -1 });
NewsItemSchema.index({ status: 1, category: 1, itemDate: -1 });

export const NewsItem: Model<INewsItem> =
  mongoose.models.NewsItem || mongoose.model<INewsItem>('NewsItem', NewsItemSchema);
