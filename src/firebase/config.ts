import { FirebaseApp, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { doc, Firestore, getDocFromServer, getFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator, Functions, getFunctions } from 'firebase/functions';
import { FirebaseStorage, getStorage } from 'firebase/storage';

function readViteEnv(value: string | undefined): string {
  const trimmed = (value || '').trim();
  const lower = trimmed.toLowerCase();
  if (
    !trimmed ||
    lower === 'delete' ||
    lower === 'none' ||
    lower === 'null' ||
    lower === 'undefined'
  ) {
    return '';
  }
  return trimmed;
}

export const firebaseConfig = {
  apiKey: readViteEnv(import.meta.env.VITE_FIREBASE_API_KEY),
  authDomain: readViteEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: readViteEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: readViteEnv(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: readViteEnv(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
  appId: readViteEnv(import.meta.env.VITE_FIREBASE_APP_ID),
};

const REQUIRED_ENV_PAIRS: ReadonlyArray<[keyof typeof firebaseConfig, string]> = [
  ['apiKey', 'VITE_FIREBASE_API_KEY'],
  ['authDomain', 'VITE_FIREBASE_AUTH_DOMAIN'],
  ['projectId', 'VITE_FIREBASE_PROJECT_ID'],
  ['appId', 'VITE_FIREBASE_APP_ID'],
];

export const missingFirebaseEnvKeys = REQUIRED_ENV_PAIRS.filter(
  ([field]) => !firebaseConfig[field]
).map(([, envName]) => envName);

export const isFirebaseConfigured = missingFirebaseEnvKeys.length === 0;

export const firestoreDatabaseId =
  readViteEnv(import.meta.env.VITE_FIREBASE_DATABASE_ID) || '(default)';

export const functionsRegion =
  readViteEnv(import.meta.env.VITE_FIREBASE_FUNCTIONS_REGION) || 'us-central1';

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;
let functionsInstance: Functions | null = null;
let storageInstance: FirebaseStorage | null = null;

if (isFirebaseConfigured) {
  appInstance = initializeApp(firebaseConfig);
  dbInstance =
    firestoreDatabaseId && firestoreDatabaseId !== '(default)'
      ? getFirestore(appInstance, firestoreDatabaseId)
      : getFirestore(appInstance);
  authInstance = getAuth(appInstance);
  functionsInstance = getFunctions(appInstance, functionsRegion);

  try {
    if (firebaseConfig.storageBucket) {
      storageInstance = getStorage(appInstance);
      storageInstance.maxUploadRetryTime = 6000;
      storageInstance.maxOperationRetryTime = 6000;
    }
  } catch {
    storageInstance = null;
  }

  const emulatorUrl = readViteEnv(import.meta.env.VITE_FIREBASE_FUNCTIONS_EMULATOR_URL);
  if (emulatorUrl) {
    try {
      const parsed = new URL(emulatorUrl);
      connectFunctionsEmulator(functionsInstance, parsed.hostname, Number(parsed.port) || 5001);
    } catch {
      // Ignore malformed emulator URL
    }
  }
}

export const firebaseApp = appInstance;
export const db = dbInstance as Firestore;
export const auth = authInstance as Auth;
export const functions = functionsInstance as Functions;
export const storage = storageInstance;

export async function testConnection(): Promise<void> {
  if (!isFirebaseConfigured || !dbInstance) {
    return;
  }
  try {
    await getDocFromServer(doc(dbInstance, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = authInstance?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
