import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { sanitizeText, VALIDATION_LIMITS } from '../lib/catalog';
import type { BarberShop } from '../types';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  myShop: BarberShop | null;
  loadingShop: boolean;
  signingIn: boolean;
  authError: string | null;
  refreshMyShop: () => Promise<void>;
  setLocalMyShop: (shop: BarberShop | null) => void;
  signInWithGoogle: () => Promise<User | null>;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [myShop, setMyShop] = useState<BarberShop | null>(null);
  const [loadingShop, setLoadingShop] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncProfile = useCallback(async (firebaseUser: User) => {
    if (!firebaseUser.email || !firebaseUser.emailVerified) return;
    const profileRef = doc(db, 'users', firebaseUser.uid);
    const displayName = sanitizeText(
      firebaseUser.displayName || firebaseUser.email.split('@')[0] || 'بەکارهێنەر',
      VALIDATION_LIMITS.NAME_MAX
    );
    const email = sanitizeText(firebaseUser.email, VALIDATION_LIMITS.EMAIL_MAX);
    const photoURL = firebaseUser.photoURL ? firebaseUser.photoURL.slice(0, 500) : '';

    try {
      const existing = await getDoc(profileRef);
      if (!existing.exists()) {
        await setDoc(profileRef, {
          uid: firebaseUser.uid,
          displayName,
          email,
          ...(photoURL ? { photoURL } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const data = existing.data();
        if (
          data.displayName !== displayName ||
          data.email !== email ||
          (photoURL && data.photoURL !== photoURL)
        ) {
          await updateDoc(profileRef, {
            displayName,
            email,
            ...(photoURL ? { photoURL } : {}),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
    }
  }, []);

  const loadShopForUid = useCallback(async (uid: string) => {
    setLoadingShop(true);
    try {
      const snap = await getDoc(doc(db, 'barberShops', uid));
      if (snap.exists()) {
        setMyShop(snap.data() as BarberShop);
      } else {
        setMyShop(null);
      }
    } catch {
      setMyShop(null);
    } finally {
      setLoadingShop(false);
    }
  }, []);

  const refreshMyShop = useCallback(async () => {
    if (!user) {
      setMyShop(null);
      return;
    }
    await loadShopForUid(user.uid);
  }, [user, loadShopForUid]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        let adminFlag =
          firebaseUser.emailVerified === true && firebaseUser.email === ADMIN_EMAIL;
        if (!adminFlag && firebaseUser.emailVerified === true) {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
            adminFlag = adminSnap.exists();
          } catch {
            adminFlag = false;
          }
        }
        setIsAdmin(adminFlag);
        void loadShopForUid(firebaseUser.uid);
        void syncProfile(firebaseUser).catch((err) => {
          console.error('Profile sync error:', err);
        });
      } else {
        setIsAdmin(false);
        setMyShop(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [syncProfile, loadShopForUid]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user') && !msg.includes('cancelled-popup-request')) {
        setAuthError('نەتوانرا بە گووگڵ بچیتە ژوورەوە. تکایە ڕێگە بە پەنجەرەی pop-up بدە و دووبارە هەوڵ بدەرەوە.');
      }
      return null;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    setMyShop(null);
    await firebaseSignOut(auth);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo(
    () => ({
      user,
      authReady,
      isAdmin,
      myShop,
      loadingShop,
      signingIn,
      authError,
      refreshMyShop,
      setLocalMyShop: setMyShop,
      signInWithGoogle,
      signOut,
      clearAuthError,
    }),
    [
      user,
      authReady,
      isAdmin,
      myShop,
      loadingShop,
      signingIn,
      authError,
      refreshMyShop,
      signInWithGoogle,
      signOut,
      clearAuthError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
