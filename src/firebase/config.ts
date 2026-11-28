import { FirebaseApp, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { doc, Firestore, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseAppletConfig from '../../firebase-applet-config.json';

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

const envConfig = {
  apiKey: readViteEnv(import.meta.env.VITE_FIREBASE_API_KEY),
  authDomain: readViteEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: readViteEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID),
  messagingSenderId: readViteEnv(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
  appId: readViteEnv(import.meta.env.VITE_FIREBASE_APP_ID),
};

const hasFullEnvConfig = Boolean(
  envConfig.apiKey &&
    envConfig.authDomain &&
    envConfig.projectId &&
    envConfig.appId
);

export const firebaseConfig = hasFullEnvConfig
  ? envConfig
  : {
      apiKey: firebaseAppletConfig.apiKey || '',
      authDomain: firebaseAppletConfig.authDomain || '',
      projectId: firebaseAppletConfig.projectId || '',
      messagingSenderId: firebaseAppletConfig.messagingSenderId || '',
      appId: firebaseAppletConfig.appId || '',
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

export const firestoreDatabaseId = hasFullEnvConfig
  ? readViteEnv(import.meta.env.VITE_FIREBASE_DATABASE_ID) || '(default)'
  : firebaseAppletConfig.firestoreDatabaseId || '(default)';

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;

if (isFirebaseConfigured) {
  appInstance = initializeApp(firebaseConfig);
  dbInstance =
    firestoreDatabaseId && firestoreDatabaseId !== '(default)'
      ? getFirestore(appInstance, firestoreDatabaseId)
      : getFirestore(appInstance);
  authInstance = getAuth(appInstance);
}

export const firebaseApp = appInstance;
export const db = dbInstance as Firestore;
export const auth = authInstance as Auth;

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
