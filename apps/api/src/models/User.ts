import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { Roles } from '@site/shared';

export interface IUserMfa {
  enabled: boolean;
  secretEnc?: string | null;
  lastAcceptedTimeStep: number;
  recoveryCodeHashes: string[];
  failedAttempts: number;
  lockedUntil?: Date | null;
  lastFailureAt?: Date | null;
}

export interface IUserEnrollment {
  tokenHash?: string | null;
  expiresAt?: Date | null;
  attempts?: number;
}

export interface IUserInvite {
  tokenHash?: string | null;
  expiresAt?: Date | null;
}

export interface IUser {
  email: string;
  passwordHash: string;
  name: string;
  role: 'admin' | 'editor';
  isActive: boolean;
  mfa: IUserMfa;
  failedLoginCount: number;
  lockedUntil?: Date | null;
  failedPasswordReauthCount: number;
  lastLoginAt?: Date | null;
  passwordChangedAt: Date;
  enrollment?: IUserEnrollment;
  invite?: IUserInvite;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = Document<unknown, object, IUser> & IUser;

export const UserSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    role: {
      type: String,
      enum: Roles,
      default: 'admin',
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    mfa: {
      enabled: {
        type: Boolean,
        default: false,
        required: true,
      },
      secretEnc: {
        type: String,
        default: null,
      },
      lastAcceptedTimeStep: {
        type: Number,
        default: 0,
        required: true,
      },
      recoveryCodeHashes: {
        type: [String],
        default: [],
        validate: [
          (val: string[]) => val.length <= 10,
          'Cannot exceed 10 recovery codes',
        ],
      },
      failedAttempts: {
        type: Number,
        default: 0,
        required: true,
      },
      lockedUntil: {
        type: Date,
        default: null,
      },
      lastFailureAt: {
        type: Date,
        default: null,
      },
    },
    failedLoginCount: {
      type: Number,
      default: 0,
      required: true,
    },
    lockedUntil: {
      type: Date,
      default: null,
    },
    failedPasswordReauthCount: {
      type: Number,
      default: 0,
      required: true,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    passwordChangedAt: {
      type: Date,
      default: () => new Date(),
      required: true,
    },
    enrollment: {
      tokenHash: {
        type: String,
        default: null,
      },
      expiresAt: {
        type: Date,
        default: null,
      },
      attempts: {
        type: Number,
        default: 0,
      },
    },
    invite: {
      tokenHash: {
        type: String,
        default: null,
      },
      expiresAt: {
        type: Date,
        default: null,
      },
    },
  },
  {
    timestamps: true,
    strict: true,
  },
);

// Indexes per docs/DATA_MODEL.md
UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ 'invite.tokenHash': 1 }, { sparse: true });
UserSchema.index({ 'enrollment.tokenHash': 1 }, { sparse: true });

export const User: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
