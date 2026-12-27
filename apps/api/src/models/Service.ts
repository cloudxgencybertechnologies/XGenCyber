import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import { Categories, IconKeys, ServiceStatuses } from '@site/shared';

export interface IServiceAudienceItem {
  title: string;
  text: string;
}

export interface IServiceProcessStep {
  title: string;
  text: string;
}

export interface IServiceFaqItem {
  question: string;
  answer: string;
}

export interface IServiceSeo {
  title?: string;
  description?: string;
}

export interface IServiceBenefitItem {
  title: string;
  description: string;
}

export interface IServiceBenefits {
  intro?: string;
  items: IServiceBenefitItem[];
}

export interface IServiceMethodologyStep {
  name: string;
  description: string;
}

export interface IServiceWhyPartnerReason {
  title: string;
  supportingLine?: string;
}

export interface IServiceWhyPartner {
  intro?: string;
  reasons: IServiceWhyPartnerReason[];
}

export interface IServiceDeliverableItem {
  title: string;
  description?: string;
}

export interface IService {
  title: string;
  slug: string;
  category: 'security' | 'ai';
  group: Types.ObjectId;
  summary: string;
  overview: string[];
  audience: IServiceAudienceItem[];
  deliverables: Array<string | IServiceDeliverableItem>;
  processSteps: IServiceProcessStep[];
  standards: string[];
  faqs: IServiceFaqItem[];
  iconKey: string;
  relatedServices: Types.ObjectId[];
  order: number;
  status: 'draft' | 'published';
  revision: number;
  seo?: IServiceSeo;
  publishedAt?: Date | null;
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
  benefits?: IServiceBenefits;
  methodology?: IServiceMethodologyStep[];
  whyPartner?: IServiceWhyPartner;
  createdAt: Date;
  updatedAt: Date;
}

export type ServiceDocument = Document<unknown, object, IService> & IService;

export const ServiceSchema = new Schema<IService>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 90,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    category: {
      type: String,
      enum: Categories,
      required: true,
    },
    group: {
      type: Schema.Types.ObjectId,
      ref: 'ServiceGroup',
      required: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      minlength: 20,
      maxlength: 160,
    },
    overview: {
      type: [String],
      required: true,
      validate: [
        (arr: string[]) => arr.length >= 1 && arr.length <= 4,
        'Overview must contain 1-4 paragraphs',
      ],
    },
    audience: {
      type: [
        new Schema(
          {
            title: { type: String, required: true, maxlength: 60, trim: true },
            text: { type: String, required: true, maxlength: 240, trim: true },
          },
          { _id: false },
        ),
      ],
      default: [],
      validate: [(arr: unknown[]) => arr.length <= 4, 'Audience items cannot exceed 4'],
    },
    deliverables: {
      type: [Schema.Types.Mixed],
      default: [],
      validate: [(arr: unknown[]) => arr.length <= 8, 'Deliverables cannot exceed 8'],
    },
    benefits: {
      type: new Schema(
        {
          intro: { type: String, maxlength: 140, trim: true },
          items: {
            type: [
              new Schema(
                {
                  title: { type: String, required: true, maxlength: 60, trim: true },
                  description: { type: String, required: true, maxlength: 200, trim: true },
                },
                { _id: false },
              ),
            ],
            default: [],
            validate: [(arr: unknown[]) => arr.length <= 6, 'Benefits cannot exceed 6 items'],
          },
        },
        { _id: false },
      ),
      default: undefined,
    },
    methodology: {
      type: [
        new Schema(
          {
            name: { type: String, required: true, maxlength: 50, trim: true },
            description: { type: String, required: true, maxlength: 200, trim: true },
          },
          { _id: false },
        ),
      ],
      default: [],
      validate: [(arr: unknown[]) => arr.length <= 6, 'Methodology steps cannot exceed 6'],
    },
    whyPartner: {
      type: new Schema(
        {
          intro: { type: String, maxlength: 300, trim: true },
          reasons: {
            type: [
              new Schema(
                {
                  title: { type: String, required: true, maxlength: 60, trim: true },
                  supportingLine: { type: String, maxlength: 140, trim: true },
                },
                { _id: false },
              ),
            ],
            default: [],
            validate: [(arr: unknown[]) => arr.length <= 6, 'WhyPartner reasons cannot exceed 6'],
          },
        },
        { _id: false },
      ),
      default: undefined,
    },
    processSteps: {
      type: [
        new Schema(
          {
            title: { type: String, required: true, maxlength: 60, trim: true },
            text: { type: String, required: true, maxlength: 300, trim: true },
          },
          { _id: false },
        ),
      ],
      default: [],
      validate: [(arr: unknown[]) => arr.length <= 8, 'Process steps cannot exceed 8'],
    },
    standards: {
      type: [String],
      default: [],
      validate: [(arr: string[]) => arr.length <= 10, 'Standards tags cannot exceed 10'],
    },
    faqs: {
      type: [
        new Schema(
          {
            question: { type: String, required: true, maxlength: 160, trim: true },
            answer: { type: String, required: true, maxlength: 800, trim: true },
          },
          { _id: false },
        ),
      ],
      default: [],
      validate: [(arr: unknown[]) => arr.length <= 8, 'FAQs cannot exceed 8'],
    },
    iconKey: {
      type: String,
      enum: IconKeys,
      required: true,
    },
    relatedServices: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Service' }],
      default: [],
      validate: [(arr: unknown[]) => arr.length <= 3, 'Related services cannot exceed 3'],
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
    seo: {
      title: { type: String, maxlength: 60, trim: true },
      description: { type: String, maxlength: 160, trim: true },
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    strict: true,
  },
);

// Indexes per docs/DATA_MODEL.md
ServiceSchema.index({ slug: 1 }, { unique: true });
ServiceSchema.index({ category: 1, group: 1, order: 1 });
ServiceSchema.index({ status: 1 });

export const Service: Model<IService> =
  mongoose.models.Service || mongoose.model<IService>('Service', ServiceSchema);
