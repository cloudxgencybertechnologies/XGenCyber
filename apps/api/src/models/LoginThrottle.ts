import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface ILoginThrottle {
  key: string;
  emailHash?: string | null;
  attempts: number;
  lockedUntil?: Date | null;
  lastAlertSentAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
}

export type LoginThrottleDocument = Document<unknown, object, ILoginThrottle> & ILoginThrottle;

export const LoginThrottleSchema = new Schema<ILoginThrottle>(
  {
    key: {
      type: String,
      required: true,
    },
    emailHash: {
      type: String,
      default: null,
      index: true,
      sparse: true,
    },
    attempts: {
      type: Number,
      default: 0,
      required: true,
    },
    lockedUntil: {
      type: Date,
      default: null,
    },
    lastAlertSentAt: {
      type: Date,
      default: null,
    },
    createdAt: {
      type: Date,
      default: () => new Date(),
      required: true,
    },
    updatedAt: {
      type: Date,
      default: () => new Date(),
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: false,
    strict: true,
  },
);

// Indexes per docs/DATA_MODEL.md
LoginThrottleSchema.index({ key: 1 }, { unique: true });
LoginThrottleSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const LoginThrottle: Model<ILoginThrottle> =
  mongoose.models.LoginThrottle ||
  mongoose.model<ILoginThrottle>('LoginThrottle', LoginThrottleSchema);
