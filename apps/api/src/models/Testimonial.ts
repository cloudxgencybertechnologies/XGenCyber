import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  TestimonialStatuses,
  type TestimonialStatus,
} from '@site/shared';

export interface ITestimonial {
  quote: string;
  authorName?: string | null;
  authorRole: string;
  organization?: string | null;
  anonymous: boolean;
  relatedServiceSlug?: string | null;
  permissionConfirmed: boolean;
  permissionNote?: string | null;
  featured: boolean;
  sortOrder: number;
  status: TestimonialStatus;
  publishedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type TestimonialDocument = Document<unknown, object, ITestimonial> & ITestimonial;

export const TestimonialSchema = new Schema<ITestimonial>(
  {
    quote: {
      type: String,
      required: true,
      trim: true,
      minlength: 20,
      maxlength: 500,
    },
    authorName: {
      type: String,
      trim: true,
      maxlength: 80,
      default: null,
    },
    authorRole: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    organization: {
      type: String,
      trim: true,
      maxlength: 80,
      default: null,
    },
    anonymous: {
      type: Boolean,
      default: false,
    },
    relatedServiceSlug: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 80,
      default: null,
    },
    permissionConfirmed: {
      type: Boolean,
      default: false,
    },
    permissionNote: {
      type: String,
      trim: true,
      maxlength: 300,
      default: null,
    },
    featured: {
      type: Boolean,
      default: false,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      required: true,
      enum: TestimonialStatuses,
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
TestimonialSchema.index({ status: 1, sortOrder: 1, publishedAt: -1 });
TestimonialSchema.index({ status: 1, relatedServiceSlug: 1, sortOrder: 1, publishedAt: -1 });
TestimonialSchema.index({ status: 1, featured: 1 });
TestimonialSchema.index({ sortOrder: 1, createdAt: -1 });

export const Testimonial: Model<ITestimonial> =
  mongoose.models.Testimonial || mongoose.model<ITestimonial>('Testimonial', TestimonialSchema);

