import mongoose from 'mongoose';

// Enable global sanitizeFilter to prevent NoSQL operator injection (SEC-031)
mongoose.set('sanitizeFilter', true);

export interface DatabaseOptions {
  autoIndex?: boolean;
  maxPoolSize?: number;
  minPoolSize?: number;
  serverSelectionTimeoutMS?: number;
  socketTimeoutMS?: number;
}

export async function connectDatabase(
  uri: string,
  nodeEnv: string = 'development',
  customOptions?: DatabaseOptions,
): Promise<typeof mongoose> {
  const options: mongoose.ConnectOptions = {
    // Disable autoIndex in production; indexes managed via migration/seed scripts (M3)
    autoIndex: customOptions?.autoIndex ?? nodeEnv !== 'production',
    maxPoolSize: customOptions?.maxPoolSize ?? 10,
    minPoolSize: customOptions?.minPoolSize ?? 2,
    serverSelectionTimeoutMS: customOptions?.serverSelectionTimeoutMS ?? 5000,
    socketTimeoutMS: customOptions?.socketTimeoutMS ?? 45000,
  };

  // NEVER log the raw MongoDB connection URI (it contains credentials or connection topology)
  return mongoose.connect(uri, options);
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close(false);
  }
}
