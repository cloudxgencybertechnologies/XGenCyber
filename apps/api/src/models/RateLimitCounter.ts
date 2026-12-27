import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface IRateLimitCounter {
  key: string;
  count: number;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type RateLimitCounterDocument = Document<unknown, object, IRateLimitCounter> & IRateLimitCounter;

export const RateLimitCounterSchema = new Schema<IRateLimitCounter>(
  {
    key: { type: String, required: true },
    count: { type: Number, default: 1, required: true },
    expiresAt: { type: Date, required: true },
  },
  {
    timestamps: true,
  },
);

RateLimitCounterSchema.index({ key: 1 }, { unique: true });
RateLimitCounterSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimitCounter: Model<IRateLimitCounter> =
  mongoose.models.RateLimitCounter ||
  mongoose.model<IRateLimitCounter>('RateLimitCounter', RateLimitCounterSchema);
