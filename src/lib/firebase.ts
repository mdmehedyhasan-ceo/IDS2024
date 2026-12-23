import { initializeApp } from 'firebase/app';
import {
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  User,
  verifyPasswordResetCode,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentSingleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { FirestoreErrorInfo, isSuperOwnerEmail, OperationType } from '../types/ids';
import { isTransientFirestoreUnavailableError, mapAuthErrorToMessage } from './firebaseErrors';

export { isTransientFirestoreUnavailableError };

const app = initializeApp(firebaseConfig);

// Use configured firestoreDatabaseId when provided; otherwise connect to the project's default database
const firestoreDatabaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId?.trim() || undefined;

function initFirestoreDb(): Firestore {
  try {
    const settings = {
      experimentalForceLongPolling: true,
      localCache: persistentLocalCache({
        tabManager: persistentSingleTabManager({ forceOwnership: true }),
      }),
    };
    return firestoreDatabaseId
      ? initializeFirestore(app, settings, firestoreDatabaseId)
      : initializeFirestore(app, settings);
  } catch {
    try {
      const settings = { experimentalForceLongPolling: true };
      return firestoreDatabaseId
        ? initializeFirestore(app, settings, firestoreDatabaseId)
        : initializeFirestore(app, settings);
    } catch {
      return firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
    }
  }
}

export const db = initFirestoreDb();
export const auth = getAuth(app);

export const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
export const DRIVE_METADATA_SCOPE = 'https://www.googleapis.com/auth/drive.metadata.readonly';
export const WORKSPACE_SCOPES = [SHEETS_SCOPE, DRIVE_METADATA_SCOPE] as const;

const OAUTH_CLIENT_ID =
  (firebaseConfig as { oAuthClientId?: string }).oAuthClientId ?? '';

const basicProvider = new GoogleAuthProvider();
basicProvider.setCustomParameters({
  prompt: 'select_account',
});

const sheetsProvider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => sheetsProvider.addScope(scope));
sheetsProvider.setCustomParameters({
  prompt: 'select_account consent',
});

// In-memory only access token cache (never persisted to localStorage/sessionStorage)
let isSigningIn = false;
let isRequestingWorkspaceToken = false;
let cachedAccessToken: string | null = null;
let cachedGoogleAccountEmail: string | null = null;

interface GisTokenResponse {
  access_token?: string;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleIdentityWindow extends Window {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          prompt?: string;
          callback: (response: GisTokenResponse) => void;
          error_callback?: (error: { type?: string; message?: string }) => void;
        }) => GisTokenClient;
        hasGrantedAllScopes?: (response: GisTokenResponse, ...scopes: string[]) => boolean;
      };
    };
  };
}

async function fetchConnectedEmailFromToken(token: string): Promise<string | null> {
  try {
    const res = await fetch(
      'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)',
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: { emailAddress?: string } };
    const email = data?.user?.emailAddress;
    return typeof email === 'string' && email.trim() ? email.trim() : null;
  } catch {
    return null;
  }
}

function getGisOAuth2() {
  if (typeof window === 'undefined') return null;
  return (window as GoogleIdentityWindow).google?.accounts?.oauth2 ?? null;
}

async function waitForGisOAuth2(timeoutMs = 3500) {
  const existing = getGisOAuth2();
  if (existing) return existing;

  const startedAt = Date.now();
  return new Promise<ReturnType<typeof getGisOAuth2>>((resolve) => {
    const timer = window.setInterval(() => {
      const oauth2 = getGisOAuth2();
      if (oauth2) {
        window.clearInterval(timer);
        resolve(oauth2);
      } else if (Date.now() - startedAt >= timeoutMs) {
        window.clearInterval(timer);
        resolve(null);
      }
    }, 100);
  });
}

function mapGisErrorToBangla(errorTypeOrCode: string, description?: string): string {
  const normalized = errorTypeOrCode.toLowerCase();
  if (normalized.includes('popup_closed') || normalized.includes('access_denied')) {
    return 'Google অনুমোদন পপ-আপটি বাতিল করা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করে সব অনুমতির ঘরে টিক দিন।';
  }
  if (normalized.includes('popup_failed_to_open') || normalized.includes('popup_blocked')) {
    return 'ব্রাউজার Google পপ-আপ ব্লক করেছে। অনুগ্রহ করে এই সাইটের জন্য Pop-up অনুমতি চালু করে আবার চেষ্টা করুন।';
  }
  if (normalized.includes('origin_mismatch') || normalized.includes('redirect_uri_mismatch')) {
    return 'এই অ্যাপের ডোমেইনটি Google OAuth-এ অনুমোদিত নয়।';
  }
  if (description && description.trim()) {
    return `Google Drive/Sheets সংযুক্ত করা যায়নি: ${description}`;
  }
  return 'Google Drive/Sheets অনুমোদন নেওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।';
}

export async function testConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (isTransientFirestoreUnavailableError(error)) {
      return false;
    }
    // Permission denied on test/connection still confirms active Firestore connectivity
    return true;
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string | null) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (!isSigningIn && onAuthSuccess) {
        onAuthSuccess(user, cachedAccessToken);
      }
    } else {
      cachedAccessToken = null;
      cachedGoogleAccountEmail = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const googleSignIn = async (
  requestSheetsScope = false,
  loginHint?: string
): Promise<{
  user: User;
  accessToken: string | null;
  email: string | null;
} | null> => {
  if (isSigningIn) {
    return null;
  }
  try {
    isSigningIn = true;
    let selectedProvider = requestSheetsScope ? sheetsProvider : basicProvider;
    const trimmedHint = loginHint?.trim().toLowerCase();
    if (trimmedHint) {
      const hintedProvider = new GoogleAuthProvider();
      if (requestSheetsScope) {
        WORKSPACE_SCOPES.forEach((scope) => hintedProvider.addScope(scope));
      }
      hintedProvider.setCustomParameters({
        prompt: requestSheetsScope ? 'select_account consent' : 'select_account',
        login_hint: trimmedHint,
      });
      selectedProvider = hintedProvider;
    }
    const result = await signInWithPopup(auth, selectedProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (requestSheetsScope && credential?.accessToken) {
      cachedAccessToken = credential.accessToken;
      cachedGoogleAccountEmail =
        (await fetchConnectedEmailFromToken(credential.accessToken)) || result.user.email;
    }
    return {
      user: result.user,
      accessToken: requestSheetsScope ? cachedAccessToken : null,
      email: requestSheetsScope ? cachedGoogleAccountEmail : null,
    };
  } catch (error) {
    const friendlyMessage = mapAuthErrorToMessage(error);
    console.warn('Google Sign-In warning:', friendlyMessage);
    throw new Error(friendlyMessage);
  } finally {
    isSigningIn = false;
  }
};

/**
 * Request an in-memory Google Drive & Sheets OAuth access token for ANY Gmail
 * account the user chooses — without changing the current Firebase Auth session/UID.
 * Falls back to Firebase signInWithPopup only when GIS is unavailable and the user
 * is already signed in via Google.
 */
export const requestGoogleWorkspaceToken = async (
  forceConsent = true
): Promise<{
  accessToken: string;
  email: string | null;
  hasDriveScope: boolean;
}> => {
  if (isRequestingWorkspaceToken) {
    throw new Error('আগের Google অনুমোদন পপ-আপটি খোলা আছে। অনুগ্রহ করে সেটি সম্পন্ন করুন বা বন্ধ করে আবার চেষ্টা করুন।');
  }

  isRequestingWorkspaceToken = true;
  try {
    const oauth2 = OAUTH_CLIENT_ID ? await waitForGisOAuth2(3500) : null;

    if (oauth2 && OAUTH_CLIENT_ID) {
      const response = await new Promise<GisTokenResponse>((resolve, reject) => {
        try {
          const client = oauth2.initTokenClient({
            client_id: OAUTH_CLIENT_ID,
            scope: WORKSPACE_SCOPES.join(' '),
            prompt: forceConsent ? 'select_account consent' : 'select_account',
            callback: (tokenResponse) => {
              if (tokenResponse.error) {
                reject(
                  new Error(
                    mapGisErrorToBangla(tokenResponse.error, tokenResponse.error_description)
                  )
                );
                return;
              }
              resolve(tokenResponse);
            },
            error_callback: (err) => {
              reject(new Error(mapGisErrorToBangla(err?.type || 'unknown', err?.message)));
            },
          });
          client.requestAccessToken({
            prompt: forceConsent ? 'select_account consent' : 'select_account',
          });
        } catch (err) {
          reject(err);
        }
      });

      if (!response.access_token) {
        throw new Error(
          'Google Sheets অনুমোদন পাওয়া যায়নি। অনুগ্রহ করে অনুমতির সব ঘরে টিক দিয়ে আবার চেষ্টা করুন।'
        );
      }

      const grantedStr = response.scope || '';
      const hasSheetsScope = oauth2.hasGrantedAllScopes
        ? oauth2.hasGrantedAllScopes(response, SHEETS_SCOPE)
        : !grantedStr || grantedStr.includes(SHEETS_SCOPE);
      const hasDriveScope = oauth2.hasGrantedAllScopes
        ? oauth2.hasGrantedAllScopes(response, DRIVE_METADATA_SCOPE)
        : !grantedStr || grantedStr.includes(DRIVE_METADATA_SCOPE);

      if (!hasSheetsScope) {
        throw new Error(
          'Google Sheets এডিট/তৈরি করার অনুমতি দেওয়া হয়নি। অনুগ্রহ করে পপ-আপে "Google Sheets" অনুমতির চেকবক্সে টিক দিয়ে Continue করুন।'
        );
      }

      cachedAccessToken = response.access_token;
      cachedGoogleAccountEmail = await fetchConnectedEmailFromToken(response.access_token);

      return {
        accessToken: response.access_token,
        email: cachedGoogleAccountEmail,
        hasDriveScope,
      };
    }

    // Fallback when GIS script is blocked/unavailable (safe only for Google-signed-in users)
    const isGoogleLinkedUser = Boolean(
      auth.currentUser?.providerData?.some((p) => p.providerId === 'google.com')
    );
    if (!isGoogleLinkedUser) {
      throw new Error(
        'Google অনুমোদন স্ক্রিপ্ট লোড হয়নি (অ্যাড-ব্লকার বা নেটওয়ার্ক সমস্যার কারণে হতে পারে)। অনুগ্রহ করে অ্যাড-ব্লকার বন্ধ করে পেজ রিফ্রেশ করুন এবং আবার চেষ্টা করুন।'
      );
    }

    const res = await googleSignIn(true);
    if (!res?.accessToken) {
      throw new Error(
        'Google Sheets অনুমোদন পাওয়া যায়নি। অনুগ্রহ করে অনুমতির সব ঘরে টিক দিয়ে আবার চেষ্টা করুন।'
      );
    }

    return {
      accessToken: res.accessToken,
      email: res.email,
      hasDriveScope: true,
    };
  } finally {
    isRequestingWorkspaceToken = false;
  }
};

export const emailPasswordRegister = async (
  email: string,
  password: string,
  displayName: string
): Promise<User> => {
  try {
    isSigningIn = true;
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 120) });
    }
    if (isSuperOwnerEmail(email) && !cred.user.emailVerified) {
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Non-blocking; user can also trigger resend in LoginGate
      }
    }
    return cred.user;
  } catch (error) {
    const friendlyMessage = mapAuthErrorToMessage(error);
    console.warn('Email Registration warning:', friendlyMessage);
    throw new Error(friendlyMessage);
  } finally {
    isSigningIn = false;
  }
};

export const emailPasswordSignIn = async (email: string, password: string): Promise<User> => {
  try {
    isSigningIn = true;
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    return cred.user;
  } catch (error) {
    const friendlyMessage = mapAuthErrorToMessage(error);
    console.warn('Email Sign-In warning:', friendlyMessage);
    throw new Error(friendlyMessage);
  } finally {
    isSigningIn = false;
  }
};

export const sendPasswordReset = async (email: string): Promise<void> => {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error) {
    const friendlyMessage = mapAuthErrorToMessage(error);
    console.warn('Password Reset warning:', friendlyMessage);
    throw new Error(friendlyMessage);
  }
};

export const verifyResetCode = async (oobCode: string): Promise<string> => {
  try {
    return await verifyPasswordResetCode(auth, oobCode);
  } catch (error) {
    const friendlyMessage = mapAuthErrorToMessage(error);
    console.warn('Verify Reset Code warning:', friendlyMessage);
    throw new Error(friendlyMessage);
  }
};

export const sendVerificationEmailToCurrentUser = async (): Promise<void> => {
  if (!auth.currentUser) {
    throw new Error('কোনো অ্যাকাউন্ট লগইন করা নেই।');
  }
  try {
    await sendEmailVerification(auth.currentUser);
  } catch (error) {
    const friendlyMessage = mapAuthErrorToMessage(error);
    console.warn('Send verification warning:', friendlyMessage);
    throw new Error(friendlyMessage);
  }
};

export const reloadCurrentUser = async (): Promise<User | null> => {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  await auth.currentUser.getIdToken(true);
  return auth.currentUser;
};

export const confirmPasswordResetCode = async (
  oobCode: string,
  newPassword: string
): Promise<void> => {
  try {
    await confirmPasswordReset(auth, oobCode, newPassword);
  } catch (error) {
    const friendlyMessage = mapAuthErrorToMessage(error);
    console.warn('Confirm Password Reset warning:', friendlyMessage);
    throw new Error(friendlyMessage);
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const getConnectedGoogleEmail = (): string | null => {
  return cachedGoogleAccountEmail;
};

export const clearAccessToken = () => {
  cachedAccessToken = null;
  cachedGoogleAccountEmail = null;
};

export const logout = async () => {
  cachedAccessToken = null;
  cachedGoogleAccountEmail = null;
  await auth.signOut();
};
