import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { FaqScopes, ServiceStatuses } from '@site/shared';

export interface IFaq {
  question: string;
  answer: string;
  scope: 'home' | 'company' | 'contact';
  order: number;
  status: 'draft' | 'published';
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

export type FaqDocument = Document<unknown, object, IFaq> & IFaq;

export const FaqSchema = new Schema<IFaq>(
  {
    question: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    answer: {
      type: String,
      required: true,
      trim: true,
      maxlength: 800,
    },
    scope: {
      type: String,
      enum: FaqScopes,
      required: true,
    },
    order: {
      type: Number,
      default: 0,
      required: true,
    },
    status: {
      type: String,
      enum: ServiceStatuses,
      default: 'draft',
      required: true,
    },
    revision: {
      type: Number,
      default: 0,
      required: true,
    },
  },
  {
    timestamps: true,
    strict: true,
  },
);

export const Faq: Model<IFaq> =
  mongoose.models.Faq || mongoose.model<IFaq>('Faq', FaqSchema);
