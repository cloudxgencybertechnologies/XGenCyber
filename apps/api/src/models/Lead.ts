import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import { InterestCategories, LeadStatuses } from '@site/shared';

/**
 * Computes the lead retention expiry timestamp (SEC-044).
 * Single canonical helper used across the application and models (M3 Requirement 8).
 */
export function computeLeadExpiresAt(
  createdAt: Date = new Date(),
  retentionMonths: number,
): Date {
  if (retentionMonths < 1) {
    throw new Error('Retention months must be at least 1');
  }
  const expiresAt = new Date(createdAt.getTime());
  expiresAt.setMonth(expiresAt.getMonth() + retentionMonths);
  return expiresAt;
}

export interface ILeadConsent {
  accepted: boolean;
  at: Date;
  policyVersion: string;
}

export interface ILeadNote {
  authorId: Types.ObjectId;
  text: string;
  at: Date;
}

export interface ILeadSource {
  page: string;
  ipHash: string;
  userAgent: string;
}

export interface ILead {
  name: string;
  email: string;
  company?: string | null;
  phone?: string | null;
  interestCategory: 'security' | 'ai' | 'both' | 'unsure';
  service?: Types.ObjectId | null;
  serviceTitleSnapshot?: string | null;
  message: string;
  consent: ILeadConsent;
  status: 'new' | 'contacted' | 'qualified' | 'closed' | 'spam';
  notes: ILeadNote[];
  source: ILeadSource;
  expiresAt: Date;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

export type LeadDocument = Document<unknown, object, ILead> & ILead;

export const LeadSchema = new Schema<ILead>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    company: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: null,
    },
    interestCategory: {
      type: String,
      enum: InterestCategories,
      required: true,
    },
    service: {
      type: Schema.Types.ObjectId,
      ref: 'Service',
      default: null,
    },
    serviceTitleSnapshot: {
      type: String,
      default: null,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 2000,
    },
    consent: {
      accepted: {
        type: Boolean,
        required: true,
        validate: [(val: boolean) => val === true, 'Consent must be explicitly accepted'],
      },
      at: {
        type: Date,
        required: true,
      },
      policyVersion: {
        type: String,
        required: true,
      },
    },
    status: {
      type: String,
      enum: LeadStatuses,
      default: 'new',
      required: true,
    },
    notes: {
      type: [
        new Schema(
          {
            authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
            text: { type: String, required: true, maxlength: 1000, trim: true },
            at: { type: Date, required: true, default: () => new Date() },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    source: {
      page: {
        type: String,
        required: true,
        maxlength: 200,
      },
      ipHash: {
        type: String,
        required: true,
      },
      userAgent: {
        type: String,
        required: true,
        maxlength: 200,
      },
    },
    expiresAt: {
      type: Date,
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

// Indexes per docs/DATA_MODEL.md
LeadSchema.index({ status: 1, createdAt: -1 });
LeadSchema.index({ email: 1 });
LeadSchema.index({ createdAt: -1 });
LeadSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB TTL Index

export const Lead: Model<ILead> =
  mongoose.models.Lead || mongoose.model<ILead>('Lead', LeadSchema);
