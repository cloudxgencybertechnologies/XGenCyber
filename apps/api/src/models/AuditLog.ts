import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface IAuditChange {
  field: string;
  from?: unknown;
  to?: unknown;
}

export interface IAuditLog {
  actor?: Types.ObjectId | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  changes: IAuditChange[];
  ipHash: string;
  userAgent: string;
  at: Date;
}

export type AuditLogDocument = Document<unknown, object, IAuditLog> & IAuditLog;

export const AuditLogSchema = new Schema<IAuditLog>(
  {
    actor: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    entityType: {
      type: String,
      required: true,
      trim: true,
    },
    entityId: {
      type: String,
      default: null,
      trim: true,
    },
    changes: {
      type: [
        new Schema(
          {
            field: { type: String, required: true },
            from: { type: Schema.Types.Mixed },
            to: { type: Schema.Types.Mixed },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    ipHash: {
      type: String,
      required: true,
    },
    userAgent: {
      type: String,
      required: true,
      maxlength: 200,
      trim: true,
    },
    at: {
      type: Date,
      required: true,
      default: () => new Date(),
    },
  },
  {
    timestamps: false, // Explicit immutable `at` timestamp per docs/DATA_MODEL.md
    strict: true,
  },
);

// Indexes per docs/DATA_MODEL.md
AuditLogSchema.index({ at: -1 });
AuditLogSchema.index({ entityType: 1, entityId: 1 });
AuditLogSchema.index({ entityType: 1, at: -1 });
AuditLogSchema.index({ actor: 1, at: -1 });

// --- Append-Only Immutability Protections (SEC-070, M3 Requirement 6) ---

// 1. Block save() on existing / non-new documents
AuditLogSchema.pre('save', function () {
  if (!this.isNew) {
    throw new Error('AuditLog is append-only: updates to existing records are forbidden');
  }
});

// 2. Block update and replacement query operations
AuditLogSchema.pre(
  ['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'findOneAndReplace'],
  function () {
    throw new Error('AuditLog is append-only: update and replace operations are forbidden');
  },
);

// 3. Block deletion operations
AuditLogSchema.pre(
  ['deleteOne', 'deleteMany', 'findOneAndDelete'],
  function () {
    throw new Error('AuditLog is append-only: delete operations are forbidden');
  },
);

// 4. Block bulkWrite operations
AuditLogSchema.pre('bulkWrite', function () {
  throw new Error('AuditLog is append-only: bulkWrite operations are forbidden');
});

export const AuditLog: Model<IAuditLog> =
  mongoose.models.AuditLog || mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
