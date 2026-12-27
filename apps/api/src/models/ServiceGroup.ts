import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { Categories } from '@site/shared';

export interface IServiceGroup {
  name: string;
  slug: string;
  category: 'security' | 'ai';
  order: number;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

export type ServiceGroupDocument = Document<unknown, object, IServiceGroup> & IServiceGroup;

export const ServiceGroupSchema = new Schema<IServiceGroup>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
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
    order: {
      type: Number,
      default: 0,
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
ServiceGroupSchema.index({ category: 1, slug: 1 }, { unique: true });

export const ServiceGroup: Model<IServiceGroup> =
  mongoose.models.ServiceGroup ||
  mongoose.model<IServiceGroup>('ServiceGroup', ServiceGroupSchema);
