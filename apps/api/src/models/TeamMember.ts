import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { ServiceStatuses } from '@site/shared';

export interface ITeamMember {
  name: string;
  roleTitle: string;
  bio: string;
  credentials: string[];
  initials: string;
  order: number;
  status: 'draft' | 'published';
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

export type TeamMemberDocument = Document<unknown, object, ITeamMember> & ITeamMember;

export const TeamMemberSchema = new Schema<ITeamMember>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    roleTitle: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    bio: {
      type: String,
      required: true,
      trim: true,
      maxlength: 400,
    },
    credentials: {
      type: [String],
      default: [],
      validate: [
        (arr: string[]) => arr.length <= 6,
        'Cannot exceed 6 credentials',
      ],
    },
    initials: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 4,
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

export const TeamMember: Model<ITeamMember> =
  mongoose.models.TeamMember ||
  mongoose.model<ITeamMember>('TeamMember', TeamMemberSchema);
