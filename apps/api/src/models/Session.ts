import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export type SessionStage = 'pending_mfa' | 'pending_enrollment' | 'authenticated';

export interface ISession {
  sessionIdHash: string;
  publicId: string;
  userId: Types.ObjectId;
  stage: SessionStage;
  pendingEnrollmentSecretEnc?: string | null;
  mfaAttempts: number;
  ipHash: string;
  userAgent: string;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
}

export type SessionDocument = Document<unknown, object, ISession> & ISession;

export const SessionSchema = new Schema<ISession>(
  {
    sessionIdHash: {
      type: String,
      required: true,
    },
    publicId: {
      type: String,
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    stage: {
      type: String,
      enum: ['pending_mfa', 'pending_enrollment', 'authenticated'],
      required: true,
    },
    pendingEnrollmentSecretEnc: {
      type: String,
      default: null,
    },
    mfaAttempts: {
      type: Number,
      default: 0,
      required: true,
    },
    ipHash: {
      type: String,
      required: true,
    },
    userAgent: {
      type: String,
      required: true,
    },
    createdAt: {
      type: Date,
      default: () => new Date(),
      required: true,
    },
    lastSeenAt: {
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
SessionSchema.index({ sessionIdHash: 1 }, { unique: true });
SessionSchema.index({ publicId: 1 }, { unique: true });
SessionSchema.index({ userId: 1, stage: 1 });
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session: Model<ISession> =
  mongoose.models.Session || mongoose.model<ISession>('Session', SessionSchema);
