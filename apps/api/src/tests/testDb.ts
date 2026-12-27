import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';

export interface TestDatabaseHandle {
  connection: mongoose.Connection;
  dbName: string;
  dropAndClose: () => Promise<void>;
}

/**
 * Resolves the base test URI.
 * Strictly uses test-only credentials (MONGODB_TEST_URI or default local test instance),
 * NEVER falling back to MONGODB_URI (dev credentials) to avoid accidental dev database contamination.
 */
export function getBaseTestUri(): string {
  if (process.env.MONGODB_TEST_URI) {
    return process.env.MONGODB_TEST_URI;
  }
  return 'mongodb://127.0.0.1:27017/sitedb_test';
}

/**
 * Builds a Mongo connection URI replacing the database component with a unique test database name.
 * Strictly validates that the target database name starts with 'sitedb_test_'.
 */
export function buildTestDbUri(baseUri: string, testDbName: string): string {
  if (!testDbName.startsWith('sitedb_test_')) {
    throw new Error(
      `CRITICAL SAFETY GUARD: Refusing to build test URI for '${testDbName}' — database name must start with 'sitedb_test_'`,
    );
  }

  if (baseUri.includes('?')) {
    const [pathPart, queryPart] = baseUri.split('?');
    const lastSlash = pathPart!.lastIndexOf('/');
    const prefix = pathPart!.substring(0, lastSlash + 1);
    return `${prefix}${testDbName}?${queryPart}`;
  } else {
    const lastSlash = baseUri.lastIndexOf('/');
    const prefix = baseUri.substring(0, lastSlash + 1);
    return `${prefix}${testDbName}`;
  }
}

/**
 * Creates an isolated MongoDB connection to a unique database `sitedb_test_<uuid>` (M3 Requirement 4).
 * Enforces a strict drop guard checking database name both BEFORE connecting and BEFORE dropping.
 */
export async function createTestDatabase(): Promise<TestDatabaseHandle> {
  const uuid = randomUUID().replace(/-/g, '');
  const dbName = `sitedb_test_${uuid}`;

  // Pre-connection safety guard (M3.1 item 5)
  if (!dbName.startsWith('sitedb_test_')) {
    throw new Error(
      `CRITICAL SAFETY GUARD: Refusing to connect to test database '${dbName}' — target name does not start with 'sitedb_test_'`,
    );
  }

  const baseUri = getBaseTestUri();
  const testUri = buildTestDbUri(baseUri, dbName);

  // Validate parsed URI before opening connection
  const parsedPath = testUri.split('?')[0] ?? '';
  const parsedDb = parsedPath.substring(parsedPath.lastIndexOf('/') + 1);
  if (!parsedDb.startsWith('sitedb_test_')) {
    throw new Error(
      `CRITICAL SAFETY GUARD: Refusing to connect to '${parsedDb}' — parsed URI database does not start with 'sitedb_test_'`,
    );
  }

  // Create isolated connection with autoIndex: false so indexes are only created when explicitly invoked
  const connection = await mongoose.createConnection(testUri, { autoIndex: false }).asPromise();

  // Post-connection safety verification
  if (!connection.name || !connection.name.startsWith('sitedb_test_')) {
    await connection.close();
    throw new Error(
      `CRITICAL SAFETY GUARD: Connected database name '${connection.name}' does not start with 'sitedb_test_'. Connection closed immediately.`,
    );
  }

  const dropAndClose = async (): Promise<void> => {
    // Hard guard: refuses to drop any database whose name does not start with sitedb_test_
    if (!connection.name || !connection.name.startsWith('sitedb_test_')) {
      throw new Error(
        `CRITICAL SAFETY GUARD: Refusing to drop database '${connection.name}' — name does not start with 'sitedb_test_'`,
      );
    }

    try {
      await connection.dropDatabase();
    } finally {
      await connection.close();
    }
  };

    return {
    connection,
    dbName,
    dropAndClose,
  };
}

/**
 * Connects both an isolated connection and default Mongoose connection
 * to the unique test database `sitedb_test_<uuid>` (M3 & M4 integration tests).
 */
export async function connectTestDatabase(): Promise<TestDatabaseHandle> {
  mongoose.set('sanitizeFilter', true);
  const handle = await createTestDatabase();
  const baseUri = getBaseTestUri();
  const testUri = buildTestDbUri(baseUri, handle.dbName);

  await mongoose.connect(testUri, { autoIndex: false });

  return {
    connection: handle.connection,
    dbName: handle.dbName,
    dropAndClose: async (): Promise<void> => {
      try {
        if (mongoose.connection.readyState !== 0) {
          await mongoose.connection.close();
        }
      } finally {
        await handle.dropAndClose();
      }
    },
  };
}

