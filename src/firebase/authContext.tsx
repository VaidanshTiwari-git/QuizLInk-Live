import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  missingFirebaseEnvKeys,
  OperationType,
} from './config';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const inFlightProfileSyncs = new Map<string, Promise<void>>();

async function syncUserProfile(user: User): Promise<void> {
  if (!db) return;
  const existingSync = inFlightProfileSyncs.get(user.uid);
  if (existingSync) {
    return existingSync;
  }

  const syncPromise = (async () => {
    const userRef = doc(db, 'users', user.uid);
    const path = `users/${user.uid}`;
    let existing;
    try {
      existing = await getDoc(userRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }

    if (existing.exists()) {
      return;
    }

    try {
      await setDoc(userRef, {
        uid: user.uid,
        name: (user.displayName || user.email?.split('@')[0] || 'Organizer').slice(0, 120),
        email: (user.email || '').slice(0, 254),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  })().finally(() => {
    inFlightProfileSyncs.delete(user.uid);
  });

  inFlightProfileSyncs.set(user.uid, syncPromise);
  return syncPromise;
}

function getMissingConfigMessage(): string {
  return `Firebase is not configured. Missing environment variables: ${missingFirebaseEnvKeys.join(', ')}.`;
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(isFirebaseConfigured);
  const [authError, setAuthError] = useState<string | null>(
    isFirebaseConfigured ? null : getMissingConfigMessage()
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      setAuthError(getMissingConfigMessage());
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setLoading(false);
      if (nextUser) {
        try {
          await syncUserProfile(nextUser);
        } catch (err) {
          console.error('Failed to sync user profile:', err);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async (): Promise<User | null> => {
    if (!isFirebaseConfigured || !auth) {
      setAuthError(getMissingConfigMessage());
      return null;
    }
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in was cancelled. Please try again when ready.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Popup was blocked by your browser. Please allow popups for this site.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
      }
      return null;
    }
  };

  const signOut = async (): Promise<void> => {
    setAuthError(null);
    if (!isFirebaseConfigured || !auth) {
      return;
    }
    await firebaseSignOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        signInWithGoogle,
        signOut,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside FirebaseProvider');
  }
  return ctx;
}
