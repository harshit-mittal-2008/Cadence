import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as fbSignOut, type User } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { syncUserProfile, updateUserAvatar } from '../lib/boardService';
import { useTheme } from './ThemeContext';

interface AuthContextValue {
  user: User | null;
  avatarUrl: string;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  updateAvatar: (nextPhotoUrl: string, boardIds?: string[]) => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [avatarUrl, setAvatarUrl] = useState('');
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const { preference } = useTheme();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAvatarUrl(nextUser?.photoURL || '');
      setAuthReady(true);
      if (nextUser) {
        syncUserProfile(preference)
          .then((profile) => {
            setAvatarUrl(profile.photoURL || nextUser.photoURL || '');
          })
          .catch((err) => {
            console.error('Failed to sync profile:', err);
          });
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signInWithGoogle = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setAuthError(null);
      } else if (msg.includes('popup-blocked')) {
        setAuthError('Popup was blocked by your browser. Please allow popups and try again.');
      } else {
        setAuthError(`Sign-in failed: ${msg}`);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const signOut = async () => {
    try {
      await fbSignOut(auth);
      setAvatarUrl('');
    } catch (err) {
      console.error('Sign-out error:', err);
    }
  };

  const updateAvatar = async (nextPhotoUrl: string, boardIds: string[] = []) => {
    await updateUserAvatar(nextPhotoUrl, boardIds);
    setAvatarUrl(nextPhotoUrl);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        avatarUrl,
        authReady,
        signingIn,
        authError,
        signInWithGoogle,
        signOut,
        updateAvatar,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
