import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { SettingKeys, type SettingKey } from '@site/shared';

export interface ISetting {
  key: SettingKey;
  value: Record<string, unknown> | unknown[];
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

export type SettingDocument = Document<unknown, object, ISetting> & ISetting;

export const SettingSchema = new Schema<ISetting>(
  {
    key: {
      type: String,
      enum: SettingKeys,
      required: true,
    },
    value: {
      type: Schema.Types.Mixed,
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
SettingSchema.index({ key: 1 }, { unique: true });

export const Setting: Model<ISetting> =
  mongoose.models.Setting || mongoose.model<ISetting>('Setting', SettingSchema);
