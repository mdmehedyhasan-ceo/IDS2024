import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import {
  clearAccessToken,
  confirmPasswordResetCode,
  db,
  emailPasswordRegister,
  emailPasswordSignIn,
  getAccessToken,
  getConnectedGoogleEmail,
  handleFirestoreError,
  initAuth,
  isTransientFirestoreUnavailableError,
  logout,
  reloadCurrentUser,
  requestGoogleWorkspaceToken,
  sendPasswordReset,
  sendVerificationEmailToCurrentUser,
  testConnection,
  verifyResetCode,
} from './lib/firebase';
import {
  computeKPIs,
  deriveDefaultUsername,
  hashLookupKey,
  hashPin,
  isLikelyPhone,
  isValidUsername,
  maskEmail,
  maskPhone,
  normalizePhoneDigits,
  normalizeUsername,
} from './lib/security';
import {
  createIdsSpreadsheet,
  isUnauthorizedSheetsError,
  syncFullLedgerToSheets,
  verifyAndPrepareSpreadsheet,
} from './lib/sheetsSync';
import type { FullBackupFile } from './lib/csvExport';
import { buildIdsSeedBundle } from './data/seedData';
import { DEFAULT_CURRENT_MONTH, ENTRY_FEE_TAKA, SOCIETY_START_MONTH, toBanglaDigits } from './data/banks';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  DEFAULT_MEMBER_TABS,
  isSuperOwnerEmail,
  OperationType,
  SOCIETY_ID,
  type AccountLookupHint,
  type AccountStatus,
  type AppTab,
  type DocumentCategory,
  type DocumentRelation,
  type IncomeExpense,
  type Investment,
  type LedgerSettings,
  type LoginDirectoryEntry,
  type Member,
  type MemberControllableTab,
  type OwnerProfile,
  type Payment,
  type PaymentMethod,
  type PhoneResetEntry,
  type RoleInvite,
  type SocietyDocument,
  type SocietyUser,
  type SyncLogEntry,
  type TransactionType,
  type TransferType,
  type UserRole,
} from './types/ids';
import {
  LoginGate,
  type EmailRegistrationPayload,
  type RegistrationPayload,
} from './components/LoginGate';
import { SideNav, OfflineIndicator, TopBar } from './components/NavigationChrome';
import type { InvestmentPayload } from './components/InvestmentsView';
import { ConfirmModal } from './components/ConfirmModal';

const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const PaymentEntryView = lazy(() =>
  import('./components/PaymentEntryView').then((m) => ({ default: m.PaymentEntryView }))
);
const AccountsApprovalView = lazy(() =>
  import('./components/AccountsApprovalView').then((m) => ({ default: m.AccountsApprovalView }))
);
const MembersView = lazy(() =>
  import('./components/MembersView').then((m) => ({ default: m.MembersView }))
);
const InvestmentsView = lazy(() =>
  import('./components/InvestmentsView').then((m) => ({ default: m.InvestmentsView }))
);
const ReportsSyncView = lazy(() =>
  import('./components/ReportsSyncView').then((m) => ({ default: m.ReportsSyncView }))
);
const RoleManagementView = lazy(() =>
  import('./components/RoleManagementView').then((m) => ({ default: m.RoleManagementView }))
);
const PersonalProfileView = lazy(() =>
  import('./components/PersonalProfileView').then((m) => ({ default: m.PersonalProfileView }))
);

type PendingConfirmAction =
  | { kind: 'sync_sheet' }
  | { kind: 'cancel_payment'; payment: Payment }
  | { kind: 'cancel_tx'; tx: IncomeExpense }
  | { kind: 'delete_doc'; docItem: SocietyDocument }
  | { kind: 'mark_inv_paid'; inv: Investment }
  | { kind: 'mark_inv_unpaid'; inv: Investment }
  | { kind: 'restore_backup'; backup: FullBackupFile }
  | null;

export default function App() {
  const isOnline = useOnlineStatus();

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [hasGoogleToken, setHasGoogleToken] = useState(false);
  const [googleAccountEmail, setGoogleAccountEmail] = useState<string | null>(null);
  const [workspaceConnectError, setWorkspaceConnectError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [societyUser, setSocietyUser] = useState<SocietyUser | null>(null);
  const [societyNotReady, setSocietyNotReady] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState<string | null>(null);
  const [settings, setSettings] = useState<LedgerSettings | null>(null);
  const [ownerProfile, setOwnerProfile] = useState<OwnerProfile | null>(null);
  const [pinUnlocked, setPinUnlocked] = useState(false);

  const [members, setMembers] = useState<Member[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [transactions, setTransactions] = useState<IncomeExpense[]>([]);
  const [documents, setDocuments] = useState<SocietyDocument[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);
  const [societyUsers, setSocietyUsers] = useState<SocietyUser[]>([]);
  const [roleInvites, setRoleInvites] = useState<RoleInvite[]>([]);

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [preselectedMemberId, setPreselectedMemberId] = useState<string | undefined>(undefined);
  const [preselectedMonth, setPreselectedMonth] = useState<string | undefined>(undefined);

  const [seeding, setSeeding] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<PendingConfirmAction>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [networkRetryNonce, setNetworkRetryNonce] = useState(0);
  const pendingRegistrationRef = useRef<RegistrationPayload | null>(null);

  const showToast = useCallback((kind: 'success' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const syncLoginDirectoryIndexes = useCallback(
    async (params: {
      uid: string;
      email: string;
      username: string;
      phone: string;
    }) => {
      const emailLower = params.email.trim().toLowerCase();
      if (!emailLower || !emailLower.includes('@')) return;

      const candidateUsername = normalizeUsername(params.username);
      if (!isValidUsername(candidateUsername)) return;

      const maskedEmail = maskEmail(emailLower);
      const digits = normalizePhoneDigits(params.phone);
      const hasPhone = digits.length >= 7 && digits.length <= 15;
      const maskedPhone = hasPhone ? maskPhone(digits) : '';
      const phoneHash = hasPhone ? await hashLookupKey('phone', digits) : '';
      const emailHash = await hashLookupKey('email', emailLower);

      try {
        const dirRef = doc(db, 'societies', SOCIETY_ID, 'loginDirectory', candidateUsername);
        const dirSnap = await getDoc(dirRef);
        if (!dirSnap.exists() || dirSnap.data()?.uid === params.uid) {
          await setDoc(dirRef, {
            usernameKey: candidateUsername,
            societyId: SOCIETY_ID,
            uid: params.uid,
            authEmail: emailLower.slice(0, 140),
            maskedEmail: maskedEmail.slice(0, 140),
            maskedPhone: maskedPhone.slice(0, 32),
            phoneHash,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.warn('Login directory sync warning:', err);
      }

      if (hasPhone && phoneHash) {
        try {
          const phoneRef = doc(db, 'societies', SOCIETY_ID, 'phoneResetIndex', phoneHash);
          const phoneSnap = await getDoc(phoneRef);
          if (!phoneSnap.exists() || phoneSnap.data()?.uid === params.uid) {
            await setDoc(phoneRef, {
              phoneHash,
              societyId: SOCIETY_ID,
              uid: params.uid,
              usernameKey: candidateUsername,
              authEmail: emailLower.slice(0, 140),
              maskedEmail: maskedEmail.slice(0, 140),
              maskedPhone: maskedPhone.slice(0, 32),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.warn('Phone reset index sync warning:', err);
        }
      }

      try {
        const emailHintRef = doc(db, 'societies', SOCIETY_ID, 'emailHintIndex', emailHash);
        const emailHintSnap = await getDoc(emailHintRef);
        if (!emailHintSnap.exists() || emailHintSnap.data()?.uid === params.uid) {
          await setDoc(emailHintRef, {
            emailHash,
            societyId: SOCIETY_ID,
            uid: params.uid,
            usernameKey: candidateUsername,
            maskedEmail: maskedEmail.slice(0, 140),
            maskedPhone: maskedPhone.slice(0, 32),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.warn('Email hint index sync warning:', err);
      }
    },
    []
  );

  const handleListenerError = useCallback(
    (err: unknown, operationType: OperationType, path: string) => {
      if (isTransientFirestoreUnavailableError(err)) {
        showToast(
          'error',
          'সার্ভার সংযোগ অস্থায়ীভাবে বিচ্ছিন্ন হয়েছে — সংযোগ ফিরলেই স্বয়ংক্রিয়ভাবে আপডেট হবে।'
        );
        return;
      }
      handleFirestoreError(err, operationType, path);
    },
    [showToast]
  );

  // Test Firestore connection on boot and re-trigger bootstrap if back online
  useEffect(() => {
    testConnection();
    const handleOnline = () => {
      testConnection();
      setNetworkRetryNonce((n) => n + 1);
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  // Auth listener with safety timeout so the Login Portal always appears promptly
  useEffect(() => {
    let settled = false;
    const safetyTimer = window.setTimeout(() => {
      if (!settled) {
        setAuthLoading(false);
      }
    }, 2500);

    const unsub = initAuth(
      (authedUser, token) => {
        settled = true;
        window.clearTimeout(safetyTimer);
        setUser(authedUser);
        setHasGoogleToken(!!token);
        setGoogleAccountEmail(token ? getConnectedGoogleEmail() : null);
        setAuthLoading(false);
      },
      () => {
        settled = true;
        window.clearTimeout(safetyTimer);
        setUser(null);
        setHasGoogleToken(false);
        setGoogleAccountEmail(null);
        setWorkspaceConnectError(null);
        setSocietyUser(null);
        setSocietyNotReady(false);
        setProfileLoadError(null);
        setSettings(null);
        setOwnerProfile(null);
        setPinUnlocked(false);
        setMembers([]);
        setPayments([]);
        setInvestments([]);
        setTransactions([]);
        setDocuments([]);
        setSyncLogs([]);
        setSocietyUsers([]);
        setRoleInvites([]);
        setAuthLoading(false);
      }
    );
    return () => {
      window.clearTimeout(safetyTimer);
      unsub();
    };
  }, []);

  // Bootstrap society & register/subscribe current SocietyUser
  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    const emailLower = (user.email || '').trim().toLowerCase();
    const isSuperOwner = isSuperOwnerEmail(emailLower);
    if (isSuperOwner && !user.emailVerified) {
      return;
    }
    const societyRef = doc(db, 'societies', SOCIETY_ID);
    const userRef = doc(db, 'societies', SOCIETY_ID, 'users', uid);

    let cancelled = false;
    let profileResolved = false;
    const profileTimer = window.setTimeout(() => {
      if (!cancelled && !profileResolved) {
        setProfileLoadError(
          'প্রোফাইল ও রোল যাচাই করতে সময় বেশি লাগছে। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন অথবা লগআউট করে পুনরায় লগইন করুন।'
        );
      }
    }, 5500);

    (async () => {
      setSocietyNotReady(false);
      setProfileLoadError(null);
      let currentSociety: LedgerSettings | null = null;
      let legacySnapExists = false;
      let legacyData: LedgerSettings | null = null;

      // 1) Ensure canonical society doc exists (Super Owner)
      if (isSuperOwner) {
        try {
          const societySnap = await getDoc(societyRef);
          currentSociety = societySnap.exists()
            ? (societySnap.data() as LedgerSettings)
            : null;

          const legacySnap = await getDoc(doc(db, 'ledgers', uid));
          legacySnapExists = legacySnap.exists();
          legacyData = legacySnap.exists() ? (legacySnap.data() as LedgerSettings) : null;

          if (!societySnap.exists() && !cancelled) {
            await setDoc(societyRef, {
              societyId: SOCIETY_ID,
              ownerUid: uid,
              ownerName: (
                legacyData?.ownerName ||
                user.displayName ||
                'Mehedy Hasan Suzon'
              )
                .trim()
                .slice(0, 120),
              spreadsheetId: (legacyData?.spreadsheetId || '').slice(0, 180),
              spreadsheetTitle: (legacyData?.spreadsheetTitle || '').slice(0, 160),
              pinHash: (legacyData?.pinHash || '').slice(0, 128),
              failedPinAttempts: Math.max(
                0,
                Math.min(100, Math.round(Number(legacyData?.failedPinAttempts || 0)))
              ),
              lockedUntilMs: Math.max(0, Math.round(Number(legacyData?.lockedUntilMs || 0))),
              seeded: false,
              lastSyncedAt: (legacyData?.lastSyncedAt || '').slice(0, 64),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          if (!cancelled) {
            const msg = err instanceof Error ? err.message : 'ডেটাবেজ সংযোগে সমস্যা হয়েছে।';
            if (isTransientFirestoreUnavailableError(err)) {
              const offlineMsg =
                'সার্ভারের সাথে সংযোগ স্থাপন করা যাচ্ছে না। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
              setProfileLoadError(offlineMsg);
              showToast('error', offlineMsg);
            } else {
              console.error('Society bootstrap error:', err);
              setProfileLoadError(`প্রোফাইল লোড করা যায়নি: ${msg}`);
            }
          }
          return;
        }
      }

      // 2) Ensure SocietyUser profile exists (for Super Owner, invited users, or pending registrations)
      try {
        const regData = pendingRegistrationRef.current;
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists() && !cancelled) {
          let inviteRole: UserRole = isSuperOwner ? 'owner' : 'member';
          let inviteStatus: AccountStatus = isSuperOwner ? 'active' : 'pending';
          let inviteLinkedMember = isSuperOwner ? 'mem_08' : '';
          let requestedMemberId = regData?.requestedMemberId || inviteLinkedMember;

          if (!isSuperOwner && emailLower) {
            try {
              const inviteSnap = await getDoc(
                doc(db, 'societies', SOCIETY_ID, 'invites', emailLower)
              );
              if (inviteSnap.exists()) {
                const invite = inviteSnap.data() as RoleInvite;
                inviteRole = invite.role;
                inviteStatus = 'active';
                inviteLinkedMember = invite.linkedMemberId || '';
                requestedMemberId = invite.linkedMemberId || requestedMemberId;
              }
            } catch {
              // No matching invite or society not initialized yet
            }
          }

          const safeDisplayName =
            (
              regData?.displayName ||
              user.displayName ||
              (isSuperOwner ? 'Mehedy Hasan Suzon' : 'IDS সদস্য')
            )
              .trim()
              .slice(0, 120) || 'IDS সদস্য';

          const chosenUsername =
            regData?.username && isValidUsername(regData.username)
              ? normalizeUsername(regData.username)
              : deriveDefaultUsername(user.email, safeDisplayName);
          const safePhone = (regData?.phone || '').trim().slice(0, 32);

          await setDoc(userRef, {
            uid,
            societyId: SOCIETY_ID,
            email: (user.email || '').trim().slice(0, 140),
            username: chosenUsername,
            displayName: safeDisplayName,
            phone: safePhone,
            fatherName: (regData?.fatherName || '').trim().slice(0, 120),
            presentAddress: (regData?.presentAddress || '').trim().slice(0, 240),
            photoUrl: (user.photoURL || '').slice(0, 60000),
            role: inviteRole,
            accountStatus: inviteStatus,
            linkedMemberId: inviteLinkedMember.slice(0, 128),
            requestedMemberId: requestedMemberId.slice(0, 128),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await syncLoginDirectoryIndexes({
            uid,
            email: user.email || '',
            username: chosenUsername,
            phone: safePhone,
          });
          pendingRegistrationRef.current = null;
        } else if (
          userSnap.exists() &&
          isSuperOwner &&
          (userSnap.data().role !== 'owner' || userSnap.data().accountStatus !== 'active') &&
          !cancelled
        ) {
          const existingData = userSnap.data() as Partial<SocietyUser>;
          const resolvedUsername =
            existingData.username && isValidUsername(existingData.username)
              ? normalizeUsername(existingData.username)
              : deriveDefaultUsername(user.email, existingData.displayName || user.displayName);
          await updateDoc(userRef, {
            role: 'owner',
            accountStatus: 'active',
            linkedMemberId: existingData.linkedMemberId || 'mem_08',
            updatedAt: serverTimestamp(),
          });
          await syncLoginDirectoryIndexes({
            uid,
            email: user.email || '',
            username: resolvedUsername,
            phone: existingData.phone || '',
          });
          pendingRegistrationRef.current = null;
        } else if (
          userSnap.exists() &&
          regData &&
          userSnap.data().accountStatus === 'pending' &&
          !cancelled
        ) {
          const existingData = userSnap.data() as Partial<SocietyUser>;
          const safeDisplayName =
            (regData.displayName || user.displayName || 'IDS সদস্য').trim().slice(0, 120) ||
            'IDS সদস্য';
          const resolvedUsername =
            regData.username && isValidUsername(regData.username)
              ? normalizeUsername(regData.username)
              : existingData.username && isValidUsername(existingData.username)
                ? normalizeUsername(existingData.username)
                : deriveDefaultUsername(user.email, safeDisplayName);
          const safePhone = (regData.phone || '').trim().slice(0, 32);
          await updateDoc(userRef, {
            username: resolvedUsername,
            displayName: safeDisplayName,
            phone: safePhone,
            fatherName: (regData.fatherName || '').trim().slice(0, 120),
            presentAddress: (regData.presentAddress || '').trim().slice(0, 240),
            photoUrl: (user.photoURL || '').slice(0, 60000),
            requestedMemberId: (regData.requestedMemberId || '').slice(0, 128),
            updatedAt: serverTimestamp(),
          });
          await syncLoginDirectoryIndexes({
            uid,
            email: user.email || '',
            username: resolvedUsername,
            phone: safePhone,
          });
          pendingRegistrationRef.current = null;
        } else if (userSnap.exists() && !cancelled) {
          const existingData = userSnap.data() as Partial<SocietyUser>;
          const resolvedUsername =
            existingData.username && isValidUsername(existingData.username)
              ? normalizeUsername(existingData.username)
              : deriveDefaultUsername(user.email, existingData.displayName || user.displayName);
          if (!existingData.username) {
            updateDoc(userRef, {
              username: resolvedUsername,
              updatedAt: serverTimestamp(),
            }).catch((e) => console.warn('Username backfill warning:', e));
          }
          await syncLoginDirectoryIndexes({
            uid,
            email: user.email || '',
            username: resolvedUsername,
            phone: existingData.phone || '',
          });
          pendingRegistrationRef.current = null;
        } else {
          pendingRegistrationRef.current = null;
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : '';
          if (isTransientFirestoreUnavailableError(err)) {
            const offlineMsg =
              'সার্ভারের সাথে সংযোগ স্থাপন করা যাচ্ছে না। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
            setProfileLoadError(offlineMsg);
            showToast('error', offlineMsg);
          } else if (msg.toLowerCase().includes('permission') && !isSuperOwner) {
            setSocietyNotReady(true);
          } else {
            console.error('User profile bootstrap error:', err);
            setProfileLoadError(
              msg
                ? `আপনার রোল যাচাই করা যায়নি: ${msg}`
                : 'আপনার রোল ও প্রোফাইল লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
            );
          }
        }
        return;
      }

      // 3) Preserve legacy /ledgers/{uid} data OR ensure the 13 baseline members & Dec 8 ledger exist
      if (isSuperOwner && !cancelled) {
        try {
          const [existingMembersCheck, existingPaymentsCheck] = await Promise.all([
            getDocs(
              query(
                collection(db, 'societies', SOCIETY_ID, 'members'),
                where('societyId', '==', SOCIETY_ID),
                limit(1)
              )
            ),
            getDocs(
              query(
                collection(db, 'societies', SOCIETY_ID, 'payments'),
                where('societyId', '==', SOCIETY_ID),
                limit(1)
              )
            ),
          ]);

          if (existingMembersCheck.empty && !cancelled) {
            const legacyMemSnap = legacySnapExists
              ? await getDocs(
                  query(collection(db, 'ledgers', uid, 'members'), where('ownerUid', '==', uid))
                )
              : null;

            if (legacyMemSnap && !legacyMemSnap.empty && !cancelled) {
              const [paySnap, invSnap, txSnap, docSnap, logSnap, profSnap] =
                await Promise.all([
                  getDocs(
                    query(
                      collection(db, 'ledgers', uid, 'payments'),
                      where('ownerUid', '==', uid)
                    )
                  ),
                  getDocs(
                    query(
                      collection(db, 'ledgers', uid, 'investments'),
                      where('ownerUid', '==', uid)
                    )
                  ),
                  getDocs(
                    query(
                      collection(db, 'ledgers', uid, 'transactions'),
                      where('ownerUid', '==', uid)
                    )
                  ),
                  getDocs(
                    query(
                      collection(db, 'ledgers', uid, 'documents'),
                      where('ownerUid', '==', uid)
                    )
                  ),
                  getDocs(
                    query(
                      collection(db, 'ledgers', uid, 'syncLogs'),
                      where('ownerUid', '==', uid)
                    )
                  ),
                  getDoc(doc(db, 'ledgers', uid, 'profile', 'owner')),
                ]);

              // Commit members FIRST so payments rules' exists(.../members/...) check succeeds
              const membersBatch = writeBatch(db);
              legacyMemSnap.forEach((d) => {
                const raw = d.data() as Partial<Member>;
                const recordId = raw.recordId || d.id;
                membersBatch.set(doc(db, 'societies', SOCIETY_ID, 'members', recordId), {
                  recordId,
                  societyId: SOCIETY_ID,
                  ownerUid: uid,
                  name: (raw.name || 'সদস্য').slice(0, 120),
                  phone: (raw.phone || '').slice(0, 32),
                  nid: (raw.nid || '').slice(0, 40),
                  address: (raw.address || '').slice(0, 240),
                  photoUrl: (raw.photoUrl || '').slice(0, 60000),
                  entryFeePaid: Boolean(raw.entryFeePaid ?? true),
                  entryFeeAmount: Math.max(
                    0,
                    Math.min(100000, Math.round(Number(raw.entryFeeAmount ?? ENTRY_FEE_TAKA)))
                  ),
                  joinMonth: /^\d{4}-\d{2}$/.test(raw.joinMonth || '')
                    ? (raw.joinMonth as string)
                    : SOCIETY_START_MONTH,
                  notes: (raw.notes || '').slice(0, 500),
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              });
              await membersBatch.commit();

              const restBatch = writeBatch(db);
              const ownerDisplay = (
                legacyData?.ownerName ||
                user.displayName ||
                'Mehedy Hasan Suzon'
              ).slice(0, 120);

              paySnap.forEach((d) => {
                const raw = d.data() as Partial<Payment>;
                const recordId = raw.recordId || d.id;
                const months =
                  Array.isArray(raw.months) && raw.months.length > 0
                    ? raw.months.slice(0, 36)
                    : [DEFAULT_CURRENT_MONTH];
                restBatch.set(doc(db, 'societies', SOCIETY_ID, 'payments', recordId), {
                  recordId,
                  societyId: SOCIETY_ID,
                  ownerUid: uid,
                  paymentId: (raw.paymentId || recordId).slice(0, 64),
                  memberId: raw.memberId || 'mem_01',
                  memberName: (raw.memberName || 'সদস্য').slice(0, 120),
                  months,
                  amount: Math.max(0, Math.round(Number(raw.amount || 0))),
                  method:
                    raw.method && ['bKash', 'Nagad', 'Bank', 'Cash'].includes(raw.method)
                      ? raw.method
                      : 'Cash',
                  senderNumber: (raw.senderNumber || '').slice(0, 40),
                  transactionId: (raw.transactionId || '').slice(0, 80),
                  paymentDate: (raw.paymentDate || '').slice(0, 20),
                  reflectDate: (raw.reflectDate || '').slice(0, 20),
                  bankName: (raw.bankName || '').slice(0, 120),
                  accountHolderName: (raw.accountHolderName || '').slice(0, 120),
                  transferType:
                    raw.transferType && ['', 'BEFTN', 'NPSB'].includes(raw.transferType)
                      ? raw.transferType
                      : '',
                  fromAccountNumber: (raw.fromAccountNumber || '').slice(0, 60),
                  status:
                    raw.status &&
                    ['pending_approval', 'active', 'rejected', 'cancelled'].includes(raw.status)
                      ? raw.status
                      : 'active',
                  submittedByUid: raw.submittedByUid || uid,
                  submittedByName: (raw.submittedByName || ownerDisplay).slice(0, 120),
                  approvedByUid: raw.approvedByUid || uid,
                  approvedByName: (raw.approvedByName || ownerDisplay).slice(0, 120),
                  approvedAt: (raw.approvedAt || '').slice(0, 64),
                  rejectionReason: (raw.rejectionReason || '').slice(0, 300),
                  notes: (raw.notes || '').slice(0, 300),
                  syncStatus:
                    raw.syncStatus && ['synced', 'pending', 'failed'].includes(raw.syncStatus)
                      ? raw.syncStatus
                      : 'pending',
                  syncError: (raw.syncError || '').slice(0, 300),
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              });

              invSnap.forEach((d) => {
                const raw = d.data() as Partial<Investment>;
                const recordId = raw.recordId || d.id;
                restBatch.set(doc(db, 'societies', SOCIETY_ID, 'investments', recordId), {
                  recordId,
                  societyId: SOCIETY_ID,
                  ownerUid: uid,
                  title: (raw.title || 'ইনভেস্টমেন্ট').slice(0, 140),
                  date: (raw.date || '').slice(0, 20),
                  amount: Math.max(1, Math.round(Number(raw.amount || 1))),
                  status: raw.status === 'Paid' ? 'Paid' : 'DUE',
                  returnedAmount: Math.max(0, Math.round(Number(raw.returnedAmount || 0))),
                  returnedDate: (raw.returnedDate || '').slice(0, 20),
                  notes: (raw.notes || '').slice(0, 400),
                  syncStatus:
                    raw.syncStatus && ['synced', 'pending', 'failed'].includes(raw.syncStatus)
                      ? raw.syncStatus
                      : 'pending',
                  syncError: (raw.syncError || '').slice(0, 300),
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              });

              txSnap.forEach((d) => {
                const raw = d.data() as Partial<IncomeExpense>;
                const recordId = raw.recordId || d.id;
                restBatch.set(doc(db, 'societies', SOCIETY_ID, 'transactions', recordId), {
                  recordId,
                  societyId: SOCIETY_ID,
                  ownerUid: uid,
                  type: raw.type === 'expense' ? 'expense' : 'profit',
                  title: (raw.title || 'এন্ট্রি').slice(0, 160),
                  investmentId: (raw.investmentId || '').slice(0, 128),
                  amount: Math.max(1, Math.round(Number(raw.amount || 1))),
                  receiveDate: (raw.receiveDate || '').slice(0, 20),
                  status: raw.status === 'cancelled' ? 'cancelled' : 'active',
                  notes: (raw.notes || '').slice(0, 400),
                  syncStatus:
                    raw.syncStatus && ['synced', 'pending', 'failed'].includes(raw.syncStatus)
                      ? raw.syncStatus
                      : 'pending',
                  syncError: (raw.syncError || '').slice(0, 300),
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              });

              docSnap.forEach((d) => {
                const raw = d.data() as Partial<SocietyDocument>;
                const recordId = raw.recordId || d.id;
                restBatch.set(doc(db, 'societies', SOCIETY_ID, 'documents', recordId), {
                  recordId,
                  societyId: SOCIETY_ID,
                  ownerUid: uid,
                  title: (raw.title || 'দলিল').slice(0, 160),
                  category:
                    raw.category &&
                    ['image', 'pdf', 'word', 'excel', 'link'].includes(raw.category)
                      ? raw.category
                      : 'link',
                  url: (raw.url || '').slice(0, 2000),
                  fileName: (raw.fileName || '').slice(0, 180),
                  relatedType:
                    raw.relatedType &&
                    ['general', 'member', 'investment'].includes(raw.relatedType)
                      ? raw.relatedType
                      : 'general',
                  relatedId: (raw.relatedId || '').slice(0, 128),
                  notes: (raw.notes || '').slice(0, 400),
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              });

              logSnap.forEach((d) => {
                const raw = d.data() as Partial<SyncLogEntry>;
                const recordId = raw.recordId || d.id;
                restBatch.set(doc(db, 'societies', SOCIETY_ID, 'syncLogs', recordId), {
                  recordId,
                  societyId: SOCIETY_ID,
                  ownerUid: uid,
                  action: (raw.action || 'SYNC').slice(0, 64),
                  targetTab: (raw.targetTab || 'ALL_6_TABS').slice(0, 64),
                  targetRecordId: (raw.targetRecordId || '').slice(0, 128),
                  status:
                    raw.status && ['success', 'pending', 'failed'].includes(raw.status)
                      ? raw.status
                      : 'success',
                  message: (raw.message || '').slice(0, 300),
                  createdAt: serverTimestamp(),
                });
              });

              if (profSnap.exists()) {
                const prof = profSnap.data() as Partial<OwnerProfile>;
                restBatch.set(doc(db, 'societies', SOCIETY_ID, 'userProfiles', uid), {
                  recordId: uid,
                  ownerUid: uid,
                  fullName: (prof.fullName || ownerDisplay).slice(0, 120),
                  designation: (prof.designation || '').slice(0, 100),
                  email: (prof.email || user.email || '').slice(0, 140),
                  phone: (prof.phone || '').slice(0, 32),
                  nid: (prof.nid || '').slice(0, 40),
                  bloodGroup: (prof.bloodGroup || '').slice(0, 12),
                  dateOfBirth: (prof.dateOfBirth || '').slice(0, 20),
                  address: (prof.address || '').slice(0, 240),
                  photoUrl: (prof.photoUrl || '').slice(0, 60000),
                  bio: (prof.bio || '').slice(0, 500),
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }

              restBatch.update(societyRef, {
                seeded: true,
                updatedAt: serverTimestamp(),
              });
              await restBatch.commit();

              if (currentSociety && !currentSociety.spreadsheetId && legacyData?.spreadsheetId) {
                await updateDoc(societyRef, {
                  spreadsheetId: legacyData.spreadsheetId.slice(0, 180),
                  spreadsheetTitle: (legacyData.spreadsheetTitle || '').slice(0, 160),
                  lastSyncedAt: (legacyData.lastSyncedAt || '').slice(0, 64),
                  updatedAt: serverTimestamp(),
                });
              }
              if (currentSociety && !currentSociety.pinHash && legacyData?.pinHash) {
                await updateDoc(societyRef, {
                  pinHash: legacyData.pinHash.slice(0, 128),
                  failedPinAttempts: Math.max(
                    0,
                    Math.min(100, Math.round(Number(legacyData.failedPinAttempts || 0)))
                  ),
                  lockedUntilMs: Math.max(0, Math.round(Number(legacyData.lockedUntilMs || 0))),
                  updatedAt: serverTimestamp(),
                });
              }
            } else if (!currentSociety?.seeded && !cancelled) {
              // Seed the 13 members FIRST, then commit payments/investments/transactions
              const bundle = buildIdsSeedBundle();
              const ownerName = (
                currentSociety?.ownerName ||
                user.displayName ||
                'Mehedy Hasan Suzon'
              ).slice(0, 120);

              const membersBatch = writeBatch(db);
              for (const m of bundle.members) {
                membersBatch.set(doc(db, 'societies', SOCIETY_ID, 'members', m.recordId), {
                  ...m,
                  societyId: SOCIETY_ID,
                  ownerUid: uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
              await membersBatch.commit();

              const restBatch = writeBatch(db);
              for (const p of bundle.payments) {
                restBatch.set(doc(db, 'societies', SOCIETY_ID, 'payments', p.recordId), {
                  ...p,
                  societyId: SOCIETY_ID,
                  ownerUid: uid,
                  submittedByUid: uid,
                  submittedByName: ownerName,
                  approvedByUid: uid,
                  approvedByName: ownerName,
                  approvedAt: '',
                  rejectionReason: '',
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
              for (const inv of bundle.investments) {
                restBatch.set(doc(db, 'societies', SOCIETY_ID, 'investments', inv.recordId), {
                  ...inv,
                  societyId: SOCIETY_ID,
                  ownerUid: uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
              for (const tx of bundle.transactions) {
                restBatch.set(doc(db, 'societies', SOCIETY_ID, 'transactions', tx.recordId), {
                  ...tx,
                  societyId: SOCIETY_ID,
                  ownerUid: uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
              restBatch.update(societyRef, {
                seeded: true,
                updatedAt: serverTimestamp(),
              });
              await restBatch.commit();
            }
          } else if (!cancelled) {
            if (existingPaymentsCheck.empty) {
              const bundle = buildIdsSeedBundle();
              const ownerName = (
                currentSociety?.ownerName ||
                user.displayName ||
                'Mehedy Hasan Suzon'
              ).slice(0, 120);
              const restBatch = writeBatch(db);
              for (const p of bundle.payments) {
                restBatch.set(doc(db, 'societies', SOCIETY_ID, 'payments', p.recordId), {
                  ...p,
                  societyId: SOCIETY_ID,
                  ownerUid: uid,
                  submittedByUid: uid,
                  submittedByName: ownerName,
                  approvedByUid: uid,
                  approvedByName: ownerName,
                  approvedAt: '',
                  rejectionReason: '',
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
              for (const inv of bundle.investments) {
                restBatch.set(doc(db, 'societies', SOCIETY_ID, 'investments', inv.recordId), {
                  ...inv,
                  societyId: SOCIETY_ID,
                  ownerUid: uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
              for (const tx of bundle.transactions) {
                restBatch.set(doc(db, 'societies', SOCIETY_ID, 'transactions', tx.recordId), {
                  ...tx,
                  societyId: SOCIETY_ID,
                  ownerUid: uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
              restBatch.update(societyRef, {
                seeded: true,
                updatedAt: serverTimestamp(),
              });
              await restBatch.commit();
            } else if (currentSociety && !currentSociety.seeded) {
              await updateDoc(societyRef, {
                seeded: true,
                updatedAt: serverTimestamp(),
              });
            }
          }
        } catch (err) {
          if (!cancelled) {
            if (isTransientFirestoreUnavailableError(err)) {
              showToast(
                'error',
                'সার্ভার সংযোগ বিচ্ছিন্ন থাকায় প্রাথমিক তথ্য লোড হয়নি — সংযোগ ফিরলে আবার চেষ্টা হবে।'
              );
            } else {
              handleFirestoreError(err, OperationType.WRITE, `societies/${SOCIETY_ID}/seed`);
            }
          }
        }
      }
    })();

    const unsubUser = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          profileResolved = true;
          window.clearTimeout(profileTimer);
          setProfileLoadError(null);
          setSocietyUser(snap.data() as SocietyUser);
        }
      },
      (err) => {
        if (isTransientFirestoreUnavailableError(err)) {
          const offlineMsg =
            'সার্ভার সংযোগ অস্থায়ীভাবে বিচ্ছিন্ন হয়েছে — সংযোগ ফিরলেই স্বয়ংক্রিয়ভাবে আপডেট হবে।';
          setProfileLoadError(offlineMsg);
          showToast('error', offlineMsg);
        } else if (!isSuperOwner) {
          profileResolved = true;
          window.clearTimeout(profileTimer);
          setSocietyNotReady(true);
        } else {
          console.error('User listener error:', err);
          setProfileLoadError(
            err instanceof Error && err.message
              ? `রোল যাচাইয়ে সমস্যা হয়েছে: ${err.message}`
              : 'রোল যাচাইয়ে সমস্যা হয়েছে। আবার চেষ্টা করুন।'
          );
        }
      }
    );

    return () => {
      cancelled = true;
      window.clearTimeout(profileTimer);
      unsubUser();
    };
  }, [user, user?.emailVerified, networkRetryNonce, showToast]);

  const isActiveUser = societyUser?.accountStatus === 'active';
  const userRole: UserRole = societyUser?.role || 'member';
  const isOwner = isActiveUser && userRole === 'owner';
  const isAdminOrOwner =
    isActiveUser && (userRole === 'owner' || userRole === 'admin');
  const isGoogleAuth = Boolean(
    user?.providerData?.some((p) => p.providerId === 'google.com')
  );
  const isApprover =
    isActiveUser && (userRole === 'owner' || userRole === 'admin' || userRole === 'accounts');
  const gatePassed =
    isActiveUser && (userRole !== 'owner' || isGoogleAuth || pinUnlocked);

  const memberAllowedTabs = useMemo<MemberControllableTab[]>(() => {
    const raw = settings?.memberAllowedTabs;
    if (!Array.isArray(raw)) return DEFAULT_MEMBER_TABS;
    const valid = raw.filter((t): t is MemberControllableTab =>
      DEFAULT_MEMBER_TABS.includes(t as MemberControllableTab)
    );
    return valid.length > 0 ? Array.from(new Set(valid)) : DEFAULT_MEMBER_TABS;
  }, [settings?.memberAllowedTabs]);

  // Subscribe to society settings once active (so Owner PIN gate can verify settings)
  useEffect(() => {
    if (!user || !isActiveUser) return;
    const unsubSettings = onSnapshot(
      doc(db, 'societies', SOCIETY_ID),
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as LedgerSettings);
        }
      },
      (err) => handleListenerError(err, OperationType.GET, `societies/${SOCIETY_ID}`)
    );
    return unsubSettings;
  }, [user, isActiveUser, handleListenerError]);

  // Keep activeTab valid if role or member tab access changes
  useEffect(() => {
    if (!isActiveUser) return;
    if (activeTab === 'roles' && !isAdminOrOwner) {
      setActiveTab(
        userRole === 'member' ? memberAllowedTabs[0] || 'profile' : 'dashboard'
      );
      return;
    }
    if ((activeTab === 'accounts_queue' || activeTab === 'reports') && !isApprover) {
      setActiveTab(
        userRole === 'member' ? memberAllowedTabs[0] || 'profile' : 'dashboard'
      );
      return;
    }
    if (
      userRole === 'member' &&
      !memberAllowedTabs.includes(activeTab as MemberControllableTab)
    ) {
      setActiveTab(memberAllowedTabs[0] || 'profile');
    }
  }, [activeTab, isActiveUser, isAdminOrOwner, isApprover, userRole, memberAllowedTabs]);

  // Subscribe to society collections once user is active & gate-passed
  useEffect(() => {
    if (!user || !gatePassed || !societyUser) return;
    const uid = user.uid;

    const unsubMembers = onSnapshot(
      query(
        collection(db, 'societies', SOCIETY_ID, 'members'),
        where('societyId', '==', SOCIETY_ID),
        limit(100)
      ),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Member);
        list.sort((a, b) => a.recordId.localeCompare(b.recordId));
        setMembers(list);
      },
      (err) => handleListenerError(err, OperationType.LIST, `societies/${SOCIETY_ID}/members`)
    );

    const unsubInvestments = onSnapshot(
      query(
        collection(db, 'societies', SOCIETY_ID, 'investments'),
        where('societyId', '==', SOCIETY_ID),
        limit(200)
      ),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Investment);
        list.sort((a, b) => a.date.localeCompare(b.date));
        setInvestments(list);
      },
      (err) => handleListenerError(err, OperationType.LIST, `societies/${SOCIETY_ID}/investments`)
    );

    const unsubTx = onSnapshot(
      query(
        collection(db, 'societies', SOCIETY_ID, 'transactions'),
        where('societyId', '==', SOCIETY_ID),
        limit(300)
      ),
      (snap) => setTransactions(snap.docs.map((d) => d.data() as IncomeExpense)),
      (err) => handleListenerError(err, OperationType.LIST, `societies/${SOCIETY_ID}/transactions`)
    );

    const unsubProfile = onSnapshot(
      doc(db, 'societies', SOCIETY_ID, 'userProfiles', uid),
      (snap) => {
        if (snap.exists()) setOwnerProfile(snap.data() as OwnerProfile);
        else setOwnerProfile(null);
      },
      (err) =>
        handleListenerError(err, OperationType.GET, `societies/${SOCIETY_ID}/userProfiles/${uid}`)
    );

    // Payments subscription: Owner/Accounts see all; Members see their own submissions + linked member's payments
    let unsubPaymentsAll: (() => void) | undefined;
    let unsubPaymentsSubmitted: (() => void) | undefined;
    let unsubPaymentsLinked: (() => void) | undefined;

    if (isApprover) {
      unsubPaymentsAll = onSnapshot(
        query(
          collection(db, 'societies', SOCIETY_ID, 'payments'),
          where('societyId', '==', SOCIETY_ID),
          limit(500)
        ),
        (snap) => setPayments(snap.docs.map((d) => d.data() as Payment)),
        (err) => handleListenerError(err, OperationType.LIST, `societies/${SOCIETY_ID}/payments`)
      );
    } else {
      let submittedDocs: Payment[] = [];
      let linkedDocs: Payment[] = [];
      const mergeMemberPayments = () => {
        const map = new Map<string, Payment>();
        for (const p of submittedDocs) map.set(p.recordId, p);
        for (const p of linkedDocs) map.set(p.recordId, p);
        setPayments(Array.from(map.values()));
      };

      unsubPaymentsSubmitted = onSnapshot(
        query(
          collection(db, 'societies', SOCIETY_ID, 'payments'),
          where('societyId', '==', SOCIETY_ID),
          where('submittedByUid', '==', uid),
          limit(250)
        ),
        (snap) => {
          submittedDocs = snap.docs.map((d) => d.data() as Payment);
          mergeMemberPayments();
        },
        (err) =>
          handleListenerError(err, OperationType.LIST, `societies/${SOCIETY_ID}/payments/mine`)
      );

      if (societyUser.linkedMemberId) {
        unsubPaymentsLinked = onSnapshot(
          query(
            collection(db, 'societies', SOCIETY_ID, 'payments'),
            where('societyId', '==', SOCIETY_ID),
            where('memberId', '==', societyUser.linkedMemberId),
            limit(250)
          ),
          (snap) => {
            linkedDocs = snap.docs.map((d) => d.data() as Payment);
            mergeMemberPayments();
          },
          (err) =>
            handleListenerError(err, OperationType.LIST, `societies/${SOCIETY_ID}/payments/linked`)
        );
      }
    }

    // Documents & SyncLogs: Approvers see all docs & logs; regular members see investment-linked deed proofs
    let unsubDocs: (() => void) | undefined;
    let unsubLogs: (() => void) | undefined;
    if (isApprover) {
      unsubDocs = onSnapshot(
        query(
          collection(db, 'societies', SOCIETY_ID, 'documents'),
          where('societyId', '==', SOCIETY_ID),
          limit(200)
        ),
        (snap) => setDocuments(snap.docs.map((d) => d.data() as SocietyDocument)),
        (err) => handleListenerError(err, OperationType.LIST, `societies/${SOCIETY_ID}/documents`)
      );

      unsubLogs = onSnapshot(
        query(
          collection(db, 'societies', SOCIETY_ID, 'syncLogs'),
          where('societyId', '==', SOCIETY_ID),
          limit(100)
        ),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as SyncLogEntry);
          list.sort((a, b) => b.recordId.localeCompare(a.recordId));
          setSyncLogs(list);
        },
        (err) => handleListenerError(err, OperationType.LIST, `societies/${SOCIETY_ID}/syncLogs`)
      );
    } else {
      unsubDocs = onSnapshot(
        query(
          collection(db, 'societies', SOCIETY_ID, 'documents'),
          where('societyId', '==', SOCIETY_ID),
          where('relatedType', '==', 'investment'),
          limit(150)
        ),
        (snap) => setDocuments(snap.docs.map((d) => d.data() as SocietyDocument)),
        (err) =>
          handleListenerError(err, OperationType.LIST, `societies/${SOCIETY_ID}/documents/investment`)
      );
    }

    // Users & Invites: Owner only
    let unsubUsers: (() => void) | undefined;
    let unsubInvites: (() => void) | undefined;
    if (isOwner) {
      unsubUsers = onSnapshot(
        query(
          collection(db, 'societies', SOCIETY_ID, 'users'),
          where('societyId', '==', SOCIETY_ID),
          limit(150)
        ),
        (snap) => setSocietyUsers(snap.docs.map((d) => d.data() as SocietyUser)),
        (err) => handleListenerError(err, OperationType.LIST, `societies/${SOCIETY_ID}/users`)
      );

      unsubInvites = onSnapshot(
        query(
          collection(db, 'societies', SOCIETY_ID, 'invites'),
          where('societyId', '==', SOCIETY_ID),
          limit(150)
        ),
        (snap) => setRoleInvites(snap.docs.map((d) => d.data() as RoleInvite)),
        (err) => handleListenerError(err, OperationType.LIST, `societies/${SOCIETY_ID}/invites`)
      );
    }

    return () => {
      unsubMembers();
      unsubInvestments();
      unsubTx();
      unsubProfile();
      unsubPaymentsAll?.();
      unsubPaymentsSubmitted?.();
      unsubPaymentsLinked?.();
      unsubDocs?.();
      unsubLogs?.();
      unsubUsers?.();
      unsubInvites?.();
    };
  }, [user, gatePassed, societyUser, isApprover, isOwner, handleListenerError]);

  const kpis = useMemo(
    () => computeKPIs(members, payments, investments, transactions, DEFAULT_CURRENT_MONTH),
    [members, payments, investments, transactions]
  );

  const pendingUsersCount = useMemo(
    () => societyUsers.filter((u) => u.accountStatus === 'pending').length,
    [societyUsers]
  );

  // One-time requested fix: revert accidental Paid status on Arua (inv_01) back to DUE
  useEffect(() => {
    if (!user || !isOwner || investments.length === 0) return;
    const fixKey = 'ids_reverted_arua_inv01_v1';
    if (window.localStorage.getItem(fixKey)) return;
    const arua = investments.find(
      (i) => i.recordId === 'inv_01' || /arua|আরোয়া|আরোয়া/i.test(i.title)
    );
    if (arua && arua.status === 'Paid') {
      window.localStorage.setItem(fixKey, 'done');
      updateDoc(doc(db, 'societies', SOCIETY_ID, 'investments', arua.recordId), {
        status: 'DUE',
        returnedAmount: 0,
        returnedDate: '',
        notes: arua.notes || '৩০ মে ২০২৫ ইনভেস্টমেন্ট',
        syncStatus: 'pending',
        syncError: '',
        updatedAt: serverTimestamp(),
      })
        .then(() => {
          showToast('success', `${arua.title} বিনিয়োগটি চলমান বিনিয়োগ করা হয়েছে।`);
        })
        .catch((err) => {
          console.warn('Auto-revert Arua warning:', err);
        });
    } else if (arua) {
      window.localStorage.setItem(fixKey, 'done');
    }
  }, [user, isOwner, investments, showToast]);

  // One-time cleanup: remove legacy "প্রতিষ্ঠাতা"/"মালিক" words beside Super Admin in saved Firestore docs
  useEffect(() => {
    if (!user || !isOwner) return;
    if (ownerProfile && /প্রতিষ্ঠা|মালিক/i.test(ownerProfile.designation || '')) {
      updateDoc(doc(db, 'societies', SOCIETY_ID, 'userProfiles', user.uid), {
        designation: 'Super Admin',
        updatedAt: serverTimestamp(),
      }).catch((err) => console.warn('Profile designation cleanup warning:', err));
    }
    const ownerMember = members.find((m) => m.recordId === 'mem_08');
    if (ownerMember && /প্রতিষ্ঠা|মালিক|সমিতির সুপার অ্যাডমিন/i.test(ownerMember.notes || '')) {
      updateDoc(doc(db, 'societies', SOCIETY_ID, 'members', ownerMember.recordId), {
        notes: 'Super Admin',
        updatedAt: serverTimestamp(),
      }).catch((err) => console.warn('Member note cleanup warning:', err));
    }
  }, [user, isOwner, ownerProfile, members]);

  // Username / Email + Password Sign-In, Registration & Forgot Password Handlers
  const handleLookupAccountHint = async (
    identifier: string
  ): Promise<AccountLookupHint | null> => {
    const trimmed = identifier.trim();
    if (!trimmed) return null;

    try {
      if (trimmed.includes('@')) {
        const emailLower = trimmed.toLowerCase();
        const emailHash = await hashLookupKey('email', emailLower);
        const snap = await getDoc(doc(db, 'societies', SOCIETY_ID, 'emailHintIndex', emailHash));
        if (snap.exists()) {
          const data = snap.data() as {
            usernameKey?: string;
            maskedEmail?: string;
            maskedPhone?: string;
          };
          return {
            usernameKey: data.usernameKey || '',
            maskedEmail: data.maskedEmail || maskEmail(emailLower),
            maskedPhone: data.maskedPhone || '',
            hasPhone: Boolean(data.maskedPhone),
          };
        }
        return {
          usernameKey: '',
          maskedEmail: maskEmail(emailLower),
          maskedPhone: '',
          hasPhone: false,
        };
      }

      if (isLikelyPhone(trimmed)) {
        const phoneHash = await hashLookupKey('phone', trimmed);
        const snap = await getDoc(doc(db, 'societies', SOCIETY_ID, 'phoneResetIndex', phoneHash));
        if (!snap.exists()) return null;
        const data = snap.data() as PhoneResetEntry;
        return {
          usernameKey: data.usernameKey || '',
          maskedEmail: data.maskedEmail || '',
          maskedPhone: data.maskedPhone || maskPhone(trimmed),
          hasPhone: true,
        };
      }

      const usernameKey = normalizeUsername(trimmed);
      if (!isValidUsername(usernameKey)) return null;
      const snap = await getDoc(doc(db, 'societies', SOCIETY_ID, 'loginDirectory', usernameKey));
      if (!snap.exists()) return null;
      const data = snap.data() as LoginDirectoryEntry;
      return {
        usernameKey: data.usernameKey,
        maskedEmail: data.maskedEmail || '',
        maskedPhone: data.maskedPhone || '',
        hasPhone: Boolean(data.maskedPhone),
      };
    } catch {
      return null;
    }
  };

  const handleEmailPasswordSignIn = async (identifier: string, password: string) => {
    setAuthError(null);
    pendingRegistrationRef.current = null;
    const trimmed = identifier.trim();
    let targetEmail = trimmed.toLowerCase();

    if (!trimmed.includes('@')) {
      const usernameKey = normalizeUsername(trimmed);
      if (!isValidUsername(usernameKey)) {
        throw new Error('সঠিক ইউজারনেম (৩–৩২ অক্ষর) অথবা ইমেইল ঠিকানা লিখুন।');
      }
      let entry: LoginDirectoryEntry | null = null;
      try {
        const dirSnap = await getDoc(doc(db, 'societies', SOCIETY_ID, 'loginDirectory', usernameKey));
        if (dirSnap.exists()) {
          entry = dirSnap.data() as LoginDirectoryEntry;
        }
      } catch (lookupErr) {
        console.warn('Username directory lookup warning:', lookupErr);
        throw new Error(
          'ইউজারনেম যাচাই করতে সার্ভারে সংযোগ করা যায়নি। অনুগ্রহ করে আপাতত আপনার পূর্ণ ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।'
        );
      }
      if (!entry) {
        throw new Error(
          'এই ইউজারনেমটি এখনো নিবন্ধিত নয়। প্রথমবার লগইনের জন্য আপনার পূর্ণ ইমেইল ও পাসওয়ার্ড ব্যবহার করুন অথবা “নতুন রেজিস্ট্রেশন” ট্যাব থেকে অ্যাকাউন্ট তৈরি করুন।'
        );
      }
      targetEmail = entry.authEmail.trim().toLowerCase();
    }

    const signedUser = await emailPasswordSignIn(targetEmail, password);
    setUser(signedUser);
    setHasGoogleToken(false);
  };

  const handleEmailPasswordRegister = async (payload: EmailRegistrationPayload) => {
    setAuthError(null);
    const usernameKey = normalizeUsername(payload.username);
    if (!isValidUsername(usernameKey)) {
      throw new Error(
        'ইউজারনেম ৩–৩২ অক্ষরের হতে হবে (শুধু ইংরেজি ছোট হাতের অক্ষর, সংখ্যা, ডট, আন্ডারস্কোর বা হাইফেন)।'
      );
    }

    try {
      const existingUsernameSnap = await getDoc(
        doc(db, 'societies', SOCIETY_ID, 'loginDirectory', usernameKey)
      );
      if (existingUsernameSnap.exists()) {
        throw new Error('এই ইউজারনেমটি ইতিমধ্যে ব্যবহৃত হয়েছে। অন্য একটি ইউজারনেম বেছে নিন।');
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('ইতিমধ্যে ব্যবহৃত')) {
        throw err;
      }
      console.warn('Username availability check skipped:', err);
    }

    pendingRegistrationRef.current = {
      username: usernameKey,
      displayName: payload.displayName,
      phone: payload.phone,
      fatherName: payload.fatherName,
      presentAddress: payload.presentAddress,
      requestedMemberId: payload.requestedMemberId,
    };
    try {
      const createdUser = await emailPasswordRegister(
        payload.email,
        payload.password,
        payload.displayName
      );
      setUser(createdUser);
      setHasGoogleToken(false);
    } catch (err) {
      pendingRegistrationRef.current = null;
      throw err;
    }
  };

  const handleSendPasswordReset = async (input: {
    identifier: string;
    usernameContext?: string;
  }): Promise<{
    hint: AccountLookupHint;
    sentVia: 'email' | 'mobile';
  }> => {
    setAuthError(null);
    const trimmed = input.identifier.trim();
    if (!trimmed) {
      throw new Error('আপনার নিবন্ধিত মোবাইল নম্বর অথবা পূর্ণ ইমেইল ঠিকানা লিখুন।');
    }

    // Optional username context check: ensures entered mobile/email matches the looked-up account
    let contextEntry: LoginDirectoryEntry | null = null;
    if (input.usernameContext && isValidUsername(input.usernameContext)) {
      const ctxSnap = await getDoc(
        doc(db, 'societies', SOCIETY_ID, 'loginDirectory', normalizeUsername(input.usernameContext))
      );
      if (ctxSnap.exists()) {
        contextEntry = ctxSnap.data() as LoginDirectoryEntry;
      }
    }

    if (trimmed.includes('@')) {
      const emailLower = trimmed.toLowerCase();
      if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(emailLower)) {
        throw new Error('সঠিক পূর্ণ ইমেইল ঠিকানা লিখুন।');
      }
      if (contextEntry && contextEntry.authEmail.trim().toLowerCase() !== emailLower) {
        throw new Error(
          `প্রদত্ত ইমেইলটি এই ইউজারনেমের (${contextEntry.usernameKey}) সাথে মেলেনি। হিন্ট দেখে সঠিক ইমেইল লিখুন: ${contextEntry.maskedEmail}`
        );
      }

      await sendPasswordReset(emailLower);
      const hint = (await handleLookupAccountHint(emailLower)) || {
        usernameKey: contextEntry?.usernameKey || '',
        maskedEmail: maskEmail(emailLower),
        maskedPhone: contextEntry?.maskedPhone || '',
        hasPhone: Boolean(contextEntry?.maskedPhone),
      };
      return { hint, sentVia: 'email' };
    }

    if (isLikelyPhone(trimmed)) {
      const phoneHash = await hashLookupKey('phone', trimmed);
      const phoneSnap = await getDoc(doc(db, 'societies', SOCIETY_ID, 'phoneResetIndex', phoneHash));
      if (!phoneSnap.exists()) {
        throw new Error(
          'এই মোবাইল নম্বরটি কোনো অ্যাকাউন্টের সাথে সংযুক্ত পাওয়া যায়নি। আপনার পূর্ণ ইমেইল ঠিকানা দিয়ে চেষ্টা করুন অথবা এডমিনের সাথে যোগাযোগ করুন।'
        );
      }
      const entry = phoneSnap.data() as PhoneResetEntry;
      if (contextEntry && contextEntry.phoneHash && contextEntry.phoneHash !== phoneHash) {
        throw new Error(
          `প্রদত্ত মোবাইল নম্বরটি এই ইউজারনেমের (${contextEntry.usernameKey}) সাথে মেলেনি। হিন্ট দেখে সঠিক নম্বর লিখুন: ${contextEntry.maskedPhone}`
        );
      }

      await sendPasswordReset(entry.authEmail);
      return {
        hint: {
          usernameKey: entry.usernameKey || '',
          maskedEmail: entry.maskedEmail || maskEmail(entry.authEmail),
          maskedPhone: entry.maskedPhone || maskPhone(trimmed),
          hasPhone: true,
        },
        sentVia: 'mobile',
      };
    }

    throw new Error('অনুগ্রহ করে সঠিক মোবাইল নম্বর (যেমন 017XXXXXXXX) অথবা পূর্ণ ইমেইল ঠিকানা লিখুন।');
  };

  const handleVerifyResetCode = async (oobCode: string) => {
    return verifyResetCode(oobCode);
  };

  const handleConfirmPasswordReset = async (oobCode: string, newPassword: string) => {
    setAuthError(null);
    await confirmPasswordResetCode(oobCode, newPassword);
  };

  const handleResendVerificationEmail = async () => {
    await sendVerificationEmailToCurrentUser();
  };

  const handleReloadAuthUser = async () => {
    const refreshed = await reloadCurrentUser();
    if (refreshed && refreshed.emailVerified) {
      setUser(refreshed);
      setNetworkRetryNonce((n) => n + 1);
      return true;
    }
    return false;
  };

  const handleWorkspaceUnauthorized = useCallback(() => {
    clearAccessToken();
    setHasGoogleToken(false);
    setGoogleAccountEmail(null);
    const msg =
      'Google Sheets/Drive সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার Google অ্যাকাউন্ট সংযুক্ত করুন।';
    setWorkspaceConnectError(msg);
    showToast('error', msg);
  }, [showToast]);

  const handleConnectGoogleSheets = async () => {
    setAuthError(null);
    setWorkspaceConnectError(null);
    try {
      const res = await requestGoogleWorkspaceToken(true);
      setHasGoogleToken(true);
      setGoogleAccountEmail(res.email);
      if (res.hasDriveScope) {
        showToast(
          'success',
          res.email
            ? `${res.email} সংযুক্ত হয়েছে — আপনার Google Sheet তালিকা লোড হচ্ছে।`
            : 'Google Drive ও Sheets সফলভাবে সংযুক্ত হয়েছে।'
        );
      } else {
        showToast(
          'success',
          'Google Sheets সংযুক্ত হয়েছে (তালিকা দেখতে Drive অনুমতিতেও টিক দিন)।'
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Google লগইন পপ-আপটি সম্পূর্ণ হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।';
      setWorkspaceConnectError(msg);
      showToast('error', msg);
    }
  };

  const handleSignOut = async () => {
    clearAccessToken();
    setHasGoogleToken(false);
    setGoogleAccountEmail(null);
    setWorkspaceConnectError(null);
    setPinUnlocked(false);
    await logout();
  };

  const handleUpdatePendingInfo = async (patch: RegistrationPayload) => {
    if (!user) return;
    const resolvedUsername =
      patch.username && isValidUsername(patch.username)
        ? normalizeUsername(patch.username)
        : societyUser?.username && isValidUsername(societyUser.username)
          ? normalizeUsername(societyUser.username)
          : deriveDefaultUsername(user.email, patch.displayName);
    try {
      await updateDoc(doc(db, 'societies', SOCIETY_ID, 'users', user.uid), {
        username: resolvedUsername,
        displayName: patch.displayName.slice(0, 120),
        phone: patch.phone.slice(0, 32),
        fatherName: patch.fatherName.slice(0, 120),
        presentAddress: patch.presentAddress.slice(0, 240),
        photoUrl: user.photoURL || '',
        requestedMemberId: patch.requestedMemberId || '',
        updatedAt: serverTimestamp(),
      });
      await syncLoginDirectoryIndexes({
        uid: user.uid,
        email: user.email || '',
        username: resolvedUsername,
        phone: patch.phone.slice(0, 32),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `societies/${SOCIETY_ID}/users/${user.uid}`);
    }
  };

  // Owner PIN handlers
  const handlePinSetup = async (pinHash: string) => {
    if (!user) return;
    const ref = doc(db, 'societies', SOCIETY_ID);
    try {
      await updateDoc(ref, {
        pinHash,
        failedPinAttempts: 0,
        lockedUntilMs: 0,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `societies/${SOCIETY_ID}`);
    }
  };

  const handlePinFailedAttempt = async (attempts: number, lockedUntilMs: number) => {
    if (!user) return;
    const ref = doc(db, 'societies', SOCIETY_ID);
    try {
      await updateDoc(ref, {
        failedPinAttempts: attempts,
        lockedUntilMs,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `societies/${SOCIETY_ID}`);
    }
  };

  const handlePinResetAttempts = async () => {
    if (!user) return;
    const ref = doc(db, 'societies', SOCIETY_ID);
    try {
      await updateDoc(ref, {
        failedPinAttempts: 0,
        lockedUntilMs: 0,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `societies/${SOCIETY_ID}`);
    }
  };

  const handleChangePin = async (newPin: string) => {
    if (!user) return;
    const hashed = await hashPin(newPin, user.uid);
    await handlePinSetup(hashed);
  };

  // Seed Exact Dec 8, 2026 IDS Data
  const handleSeedRealData = async () => {
    if (!user || !isOwner || settings?.seeded) return;
    setSeeding(true);
    const uid = user.uid;
    const ownerName = settings?.ownerName || user.displayName || 'Mehedy Hasan Suzon';
    try {
      const bundle = buildIdsSeedBundle();

      // Commit members FIRST so payments rules' exists(.../members/...) check succeeds
      const membersBatch = writeBatch(db);
      for (const m of bundle.members) {
        membersBatch.set(doc(db, 'societies', SOCIETY_ID, 'members', m.recordId), {
          ...m,
          societyId: SOCIETY_ID,
          ownerUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await membersBatch.commit();

      const batch = writeBatch(db);
      for (const p of bundle.payments) {
        batch.set(doc(db, 'societies', SOCIETY_ID, 'payments', p.recordId), {
          ...p,
          societyId: SOCIETY_ID,
          ownerUid: uid,
          submittedByUid: uid,
          submittedByName: ownerName.slice(0, 120),
          approvedByUid: uid,
          approvedByName: ownerName.slice(0, 120),
          approvedAt: '',
          rejectionReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const inv of bundle.investments) {
        batch.set(doc(db, 'societies', SOCIETY_ID, 'investments', inv.recordId), {
          ...inv,
          societyId: SOCIETY_ID,
          ownerUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const tx of bundle.transactions) {
        batch.set(doc(db, 'societies', SOCIETY_ID, 'transactions', tx.recordId), {
          ...tx,
          societyId: SOCIETY_ID,
          ownerUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.update(doc(db, 'societies', SOCIETY_ID), {
        seeded: true,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      showToast('success', 'Google Sheet অনুযায়ী IDS হিসাব (মোট সংগ্রহ ৳৭,০৯,০০০ / নগদ ৳১,০৬,৯৫০) লোড হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `societies/${SOCIETY_ID}/seed`);
    } finally {
      setSeeding(false);
    }
  };

  // Non-destructive reconciliation against the uploaded Google Sheet (IDS_4f109e81)
  const handleApplySheetSnapshot = async () => {
    if (!user || !isOwner) return;
    const uid = user.uid;
    const ownerName = (settings?.ownerName || user.displayName || 'Mehedy Hasan Suzon').slice(0, 120);
    try {
      const bundle = buildIdsSeedBundle();
      const existingMemberIds = new Set(members.map((m) => m.recordId));
      const existingPaymentIds = new Set(payments.map((p) => p.recordId));
      const decPaidMemberIds = new Set(
        payments
          .filter((p) => p.status === 'active' && p.months.includes('2026-12'))
          .map((p) => p.memberId)
      );
      const existingTxIds = new Set(transactions.map((t) => t.recordId));

      const batch = writeBatch(db);
      let addedPayments = 0;
      let addedTx = 0;

      for (const p of bundle.payments) {
        if (!p.recordId.startsWith('pay_dec26_')) continue;
        if (!existingMemberIds.has(p.memberId)) continue;
        if (existingPaymentIds.has(p.recordId) || decPaidMemberIds.has(p.memberId)) continue;

        batch.set(doc(db, 'societies', SOCIETY_ID, 'payments', p.recordId), {
          ...p,
          societyId: SOCIETY_ID,
          ownerUid: uid,
          submittedByUid: uid,
          submittedByName: ownerName,
          approvedByUid: uid,
          approvedByName: ownerName,
          approvedAt: new Date().toISOString(),
          rejectionReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        addedPayments += 1;
      }

      const profitAdjustment = bundle.transactions.find((t) => t.recordId === 'tx_prof_07');
      if (profitAdjustment && !existingTxIds.has(profitAdjustment.recordId)) {
        batch.set(doc(db, 'societies', SOCIETY_ID, 'transactions', profitAdjustment.recordId), {
          ...profitAdjustment,
          societyId: SOCIETY_ID,
          ownerUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        addedTx += 1;
      }

      if (addedPayments === 0 && addedTx === 0) {
        showToast('success', 'অ্যাপের হিসাব ইতিমধ্যেই Google Sheet-এর সাথে মিলে আছে — কোনো নতুন এন্ট্রি লাগেনি।');
        return;
      }

      await batch.commit();
      showToast(
        'success',
        `Google Sheet সমন্বয় সম্পন্ন: ${toBanglaDigits(addedPayments)} টি ডিসেম্বর'২৬ জমা ও ${toBanglaDigits(addedTx)} টি লাভ এন্ট্রি যুক্ত হয়েছে। (মোট সংগ্রহ ৳৭,০৯,০০০ · নগদ ৳১,০৬,৯৫০)`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `societies/${SOCIETY_ID}/reconcile`);
      throw err;
    }
  };

  // Sync to Google Sheets (Owner & Accounts)
  const executeFullSheetSync = async () => {
    if (!user || !isApprover || !settings?.spreadsheetId) return;
    const token = getAccessToken();
    if (!token) {
      showToast('error', 'Google Sheets অনুমতি সক্রিয় নেই। অনুগ্রহ করে আবার Google সংযুক্ত করুন।');
      return;
    }
    if (!isOnline) {
      showToast('error', 'ইন্টারনেট সংযোগ নেই। এন্ট্রিগুলো কিউতে সংরক্ষিত আছে।');
      return;
    }

    setIsSyncing(true);
    const uid = user.uid;
    try {
      const syncedAt = await syncFullLedgerToSheets(token, settings.spreadsheetId, {
        members,
        payments,
        investments,
        transactions,
        syncLogs,
        kpis,
      });

      const batch = writeBatch(db);
      for (const p of payments) {
        if ((p.status === 'active' || p.status === 'cancelled') && p.syncStatus !== 'synced') {
          batch.update(doc(db, 'societies', SOCIETY_ID, 'payments', p.recordId), {
            syncStatus: 'synced',
            syncError: '',
            updatedAt: serverTimestamp(),
          });
        }
      }
      for (const inv of investments) {
        if (inv.syncStatus !== 'synced') {
          batch.update(doc(db, 'societies', SOCIETY_ID, 'investments', inv.recordId), {
            syncStatus: 'synced',
            syncError: '',
            updatedAt: serverTimestamp(),
          });
        }
      }
      for (const tx of transactions) {
        if (tx.syncStatus !== 'synced') {
          batch.update(doc(db, 'societies', SOCIETY_ID, 'transactions', tx.recordId), {
            syncStatus: 'synced',
            syncError: '',
            updatedAt: serverTimestamp(),
          });
        }
      }

      batch.update(doc(db, 'societies', SOCIETY_ID), {
        spreadsheetId: settings.spreadsheetId,
        spreadsheetTitle: settings.spreadsheetTitle,
        lastSyncedAt: syncedAt,
        updatedAt: serverTimestamp(),
      });

      const logId = `log_${Date.now()}`;
      batch.set(doc(db, 'societies', SOCIETY_ID, 'syncLogs', logId), {
        recordId: logId,
        societyId: SOCIETY_ID,
        ownerUid: uid,
        action: 'FULL_SYNC',
        targetTab: 'ALL_6_TABS',
        targetRecordId: settings.spreadsheetId,
        status: 'success',
        message: '৬টি ট্যাবে সফলভাবে সিঙ্ক সম্পন্ন হয়েছে',
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      showToast('success', 'Google Sheet-এর ৬টি ট্যাবে সফলভাবে সিঙ্ক সম্পন্ন হয়েছে।');
    } catch (err) {
      if (isUnauthorizedSheetsError(err)) {
        handleWorkspaceUnauthorized();
      }
      const msg = err instanceof Error ? err.message : 'সিঙ্ক ব্যর্থ হয়েছে';
      const logId = `log_${Date.now()}`;
      try {
        await setDoc(doc(db, 'societies', SOCIETY_ID, 'syncLogs', logId), {
          recordId: logId,
          societyId: SOCIETY_ID,
          ownerUid: uid,
          action: 'FULL_SYNC',
          targetTab: 'ALL_6_TABS',
          targetRecordId: settings.spreadsheetId,
          status: 'failed',
          message: msg.slice(0, 290),
          createdAt: serverTimestamp(),
        });
      } catch {
        // ignore log write failure
      }
      if (!isUnauthorizedSheetsError(err)) {
        showToast('error', `Google Sheet সিঙ্ক ব্যর্থ (কিউতে আছে): ${msg}`);
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const requestSyncNow = () => {
    if (!isApprover) return;
    if (!settings?.spreadsheetId) {
      setActiveTab('reports');
      showToast('error', 'প্রথমে একটি Google Sheet তৈরি বা সংযুক্ত করুন।');
      return;
    }
    setConfirmAction({ kind: 'sync_sheet' });
  };

  const ensureGoogleSheetsToken = async (): Promise<string> => {
    const existing = getAccessToken();
    if (existing) return existing;
    setWorkspaceConnectError(null);
    const res = await requestGoogleWorkspaceToken(true);
    setHasGoogleToken(true);
    setGoogleAccountEmail(res.email);
    return res.accessToken;
  };

  const handleCreateNewSheet = async (customTitle?: string) => {
    if (!user || !isApprover) return;
    try {
      const token = await ensureGoogleSheetsToken();
      const created = await createIdsSpreadsheet(
        token,
        settings?.ownerName || 'Mehedy Hasan Suzon',
        customTitle
      );
      await updateDoc(doc(db, 'societies', SOCIETY_ID), {
        spreadsheetId: created.spreadsheetId,
        spreadsheetTitle: created.title,
        lastSyncedAt: '',
        updatedAt: serverTimestamp(),
      });
      setConfirmAction({ kind: 'sync_sheet' });
    } catch (err) {
      if (isUnauthorizedSheetsError(err)) {
        handleWorkspaceUnauthorized();
      }
      throw err;
    }
  };

  const handleConnectExistingSheet = async (spreadsheetId: string) => {
    if (!user || !isApprover) return;
    try {
      const token = await ensureGoogleSheetsToken();
      const info = await verifyAndPrepareSpreadsheet(token, spreadsheetId);
      await updateDoc(doc(db, 'societies', SOCIETY_ID), {
        spreadsheetId: info.spreadsheetId,
        spreadsheetTitle: info.title,
        lastSyncedAt: settings?.lastSyncedAt || '',
        updatedAt: serverTimestamp(),
      });
      setConfirmAction({ kind: 'sync_sheet' });
    } catch (err) {
      if (isUnauthorizedSheetsError(err)) {
        handleWorkspaceUnauthorized();
      }
      throw err;
    }
  };

  const currentUserDisplayName =
    ownerProfile?.fullName || societyUser?.displayName || user?.displayName || 'IDS User';

  // Save Payment (Direct active for Owner/Accounts; pending_approval for Member)
  const handleSavePayment = async (input: {
    memberId: string;
    memberName: string;
    months: string[];
    amount: number;
    method: PaymentMethod;
    senderNumber: string;
    transactionId: string;
    paymentDate: string;
    reflectDate: string;
    bankName: string;
    accountHolderName: string;
    transferType: TransferType;
    fromAccountNumber: string;
    notes: string;
  }) => {
    if (!user) return;
    if (userRole === 'member') {
      if (!memberAllowedTabs.includes('payment')) {
        throw new Error('জমা এন্ট্রি ট্যাব বর্তমানে বন্ধ রাখা হয়েছে।');
      }
      if (!societyUser?.linkedMemberId || input.memberId !== societyUser.linkedMemberId) {
        throw new Error('সদস্য অ্যাকাউন্ট থেকে শুধুমাত্র নিজের মাসিক জমা এন্ট্রি দেওয়া যাবে।');
      }
    }
    const uid = user.uid;
    const recordId = `pay_${Date.now()}`;
    const paymentId = `IDS-${Date.now().toString().slice(-6)}`;
    const nowIso = new Date().toISOString();

    try {
      await setDoc(doc(db, 'societies', SOCIETY_ID, 'payments', recordId), {
        recordId,
        societyId: SOCIETY_ID,
        ownerUid: settings?.ownerUid || uid,
        paymentId,
        ...input,
        status: isApprover ? 'active' : 'pending_approval',
        submittedByUid: uid,
        submittedByName: currentUserDisplayName.slice(0, 120),
        approvedByUid: isApprover ? uid : '',
        approvedByName: isApprover ? currentUserDisplayName.slice(0, 120) : '',
        approvedAt: isApprover ? nowIso : '',
        rejectionReason: '',
        syncStatus: 'pending',
        syncError: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (isApprover) {
        if (settings?.spreadsheetId && hasGoogleToken && isOnline) {
          setConfirmAction({ kind: 'sync_sheet' });
        } else {
          showToast('success', 'জমা সেভ হয়েছে (Google Sheet সিঙ্ক কিউতে রাখা হয়েছে)।');
        }
      } else {
        showToast('success', 'জমার অনুরোধ অ্যাকাউন্টসে পাঠানো হয়েছে (Pending)।');
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `societies/${SOCIETY_ID}/payments/${recordId}`
      );
    }
  };

  // Accounts Approval & Rejection
  const handleApprovePayment = async (payment: Payment) => {
    if (!user || !isApprover) return;
    try {
      await updateDoc(doc(db, 'societies', SOCIETY_ID, 'payments', payment.recordId), {
        status: 'active',
        approvedByUid: user.uid,
        approvedByName: currentUserDisplayName.slice(0, 120),
        approvedAt: new Date().toISOString(),
        syncStatus: 'pending',
        syncError: '',
        updatedAt: serverTimestamp(),
      });
      if (settings?.spreadsheetId && hasGoogleToken && isOnline) {
        setConfirmAction({ kind: 'sync_sheet' });
      } else {
        showToast('success', `${payment.memberName}-এর জমা অনুমোদিত হয়ে মূল হিসাবে যুক্ত হয়েছে।`);
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `societies/${SOCIETY_ID}/payments/${payment.recordId}`
      );
    }
  };

  const handleRejectPayment = async (payment: Payment, reason: string) => {
    if (!user || !isApprover) return;
    try {
      await updateDoc(doc(db, 'societies', SOCIETY_ID, 'payments', payment.recordId), {
        status: 'rejected',
        approvedByUid: user.uid,
        approvedByName: currentUserDisplayName.slice(0, 120),
        approvedAt: new Date().toISOString(),
        rejectionReason: reason.slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      showToast('success', `${payment.memberName}-এর জমার অনুরোধ প্রত্যাখ্যান করা হয়েছে।`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `societies/${SOCIETY_ID}/payments/${payment.recordId}`
      );
    }
  };

  // Owner / Super Admin Role Verification & Member Link
  const handleUpdateUserAccess = async (
    targetUid: string,
    patch: {
      role: UserRole;
      accountStatus: AccountStatus;
      linkedMemberId: string;
      syncProfileToMember?: boolean;
    }
  ) => {
    if (!user || !isOwner) return;
    try {
      await updateDoc(doc(db, 'societies', SOCIETY_ID, 'users', targetUid), {
        role: patch.role,
        accountStatus: patch.accountStatus,
        linkedMemberId: patch.linkedMemberId,
        updatedAt: serverTimestamp(),
      });

      if (patch.syncProfileToMember && patch.linkedMemberId) {
        const targetUser = societyUsers.find((u) => u.uid === targetUid);
        const targetMember = members.find((m) => m.recordId === patch.linkedMemberId);
        if (targetUser && targetMember) {
          const nextPhone = targetMember.phone || targetUser.phone || '';
          const nextPhoto = targetMember.photoUrl || targetUser.photoUrl || '';
          const nextAddress = targetMember.address || targetUser.presentAddress || '';
          if (
            nextPhone !== targetMember.phone ||
            nextPhoto !== targetMember.photoUrl ||
            nextAddress !== targetMember.address
          ) {
            await updateDoc(
              doc(db, 'societies', SOCIETY_ID, 'members', patch.linkedMemberId),
              {
                name: targetMember.name,
                phone: nextPhone.slice(0, 32),
                nid: targetMember.nid,
                address: nextAddress.slice(0, 240),
                photoUrl: nextPhoto.slice(0, 60000),
                notes: targetMember.notes,
                updatedAt: serverTimestamp(),
              }
            );
          }
        }
      }

      showToast(
        'success',
        patch.accountStatus === 'active'
          ? 'সদস্য ভেরিফাই হয়ে বিদ্যমান নামের সাথে যুক্ত হয়েছে।'
          : 'ব্যবহারকারীর রোল ও অবস্থা আপডেট হয়েছে।'
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `societies/${SOCIETY_ID}/users/${targetUid}`
      );
    }
  };

  const handleCreateInvite = async (input: {
    email: string;
    role: UserRole;
    linkedMemberId: string;
    note: string;
  }) => {
    if (!user || !isOwner) return;
    const inviteId = input.email.trim().toLowerCase();
    const inviteRef = doc(db, 'societies', SOCIETY_ID, 'invites', inviteId);
    try {
      const existingSnap = await getDoc(inviteRef);
      if (existingSnap.exists()) {
        await updateDoc(inviteRef, {
          role: input.role,
          linkedMemberId: input.linkedMemberId,
          note: input.note.slice(0, 200),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(inviteRef, {
          inviteId,
          societyId: SOCIETY_ID,
          email: inviteId,
          role: input.role,
          linkedMemberId: input.linkedMemberId,
          note: input.note.slice(0, 200),
          createdByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast('success', `${inviteId} অগ্রিম অনুমোদিত হয়েছে।`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `societies/${SOCIETY_ID}/invites/${inviteId}`
      );
    }
  };

  const handleDeleteInvite = async (inviteId: string) => {
    if (!user || !isOwner) return;
    try {
      await deleteDoc(doc(db, 'societies', SOCIETY_ID, 'invites', inviteId));
      showToast('success', 'অগ্রিম অনুমোদন তালিকা থেকে মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `societies/${SOCIETY_ID}/invites/${inviteId}`
      );
    }
  };

  // Super Admin & Admin: Toggle which tabs regular Members can access
  const handleUpdateMemberTabs = async (nextTabs: MemberControllableTab[]) => {
    if (!user || !isAdminOrOwner) return;
    const cleanTabs = Array.from(
      new Set(
        nextTabs.filter((t): t is MemberControllableTab =>
          DEFAULT_MEMBER_TABS.includes(t)
        )
      )
    );
    if (cleanTabs.length === 0) {
      throw new Error('সদস্যদের জন্য অন্তত ১টি ট্যাব চালু রাখতে হবে।');
    }
    try {
      await updateDoc(doc(db, 'societies', SOCIETY_ID), {
        memberAllowedTabs: cleanTabs,
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'সদস্যদের ট্যাব অ্যাক্সেস আপডেট হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `societies/${SOCIETY_ID}`);
    }
  };

  // Add / Edit Member
  const handleAddMember = async (input: {
    name: string;
    phone: string;
    nid: string;
    address: string;
    photoUrl: string;
    notes: string;
  }) => {
    if (!user || !isApprover) return;
    const recordId = `mem_${Date.now()}`;
    try {
      await setDoc(doc(db, 'societies', SOCIETY_ID, 'members', recordId), {
        recordId,
        societyId: SOCIETY_ID,
        ownerUid: settings?.ownerUid || user.uid,
        ...input,
        entryFeePaid: true,
        entryFeeAmount: ENTRY_FEE_TAKA,
        joinMonth: SOCIETY_START_MONTH,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('success', `${input.name} সদস্য হিসেবে যুক্ত হয়েছেন।`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `societies/${SOCIETY_ID}/members/${recordId}`
      );
    }
  };

  const handleUpdateMember = async (
    memberId: string,
    patch: {
      name: string;
      phone: string;
      nid: string;
      address: string;
      photoUrl: string;
      notes: string;
    }
  ) => {
    if (!user || !isApprover) return;
    try {
      await updateDoc(doc(db, 'societies', SOCIETY_ID, 'members', memberId), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'সদস্যের তথ্য ও প্রোফাইল ছবি আপডেট হয়েছে।');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `societies/${SOCIETY_ID}/members/${memberId}`
      );
    }
  };

  // Investments & Transactions
  const handleAddInvestment = async (input: InvestmentPayload) => {
    if (!user || !isApprover) return;
    const recordId = `inv_${Date.now()}`;
    try {
      await setDoc(doc(db, 'societies', SOCIETY_ID, 'investments', recordId), {
        recordId,
        societyId: SOCIETY_ID,
        ownerUid: settings?.ownerUid || user.uid,
        title: input.title.slice(0, 140),
        date: input.date.slice(0, 20),
        amount: Math.max(1, Math.round(input.amount)),
        projectType: input.projectType,
        partyName: input.partyName.slice(0, 140),
        partyPhone: input.partyPhone.slice(0, 32),
        locationAddress: input.locationAddress.slice(0, 240),
        landArea: input.landArea.slice(0, 120),
        dagNumber: input.dagNumber.slice(0, 120),
        witnesses: input.witnesses.slice(0, 300),
        ownershipDetails: input.ownershipDetails.slice(0, 500),
        notes: input.notes.slice(0, 800),
        status: 'DUE',
        returnedAmount: 0,
        returnedDate: '',
        syncStatus: 'pending',
        syncError: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (settings?.spreadsheetId && hasGoogleToken && isOnline) {
        setConfirmAction({ kind: 'sync_sheet' });
      } else {
        showToast('success', 'নতুন বিনিয়োগ সেভ হয়েছে।');
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `societies/${SOCIETY_ID}/investments/${recordId}`
      );
    }
  };

  const handleUpdateInvestment = async (investmentId: string, patch: InvestmentPayload) => {
    if (!user || !isApprover) return;
    try {
      await updateDoc(doc(db, 'societies', SOCIETY_ID, 'investments', investmentId), {
        title: patch.title.slice(0, 140),
        date: patch.date.slice(0, 20),
        amount: Math.max(1, Math.round(patch.amount)),
        projectType: patch.projectType,
        partyName: patch.partyName.slice(0, 140),
        partyPhone: patch.partyPhone.slice(0, 32),
        locationAddress: patch.locationAddress.slice(0, 240),
        landArea: patch.landArea.slice(0, 120),
        dagNumber: patch.dagNumber.slice(0, 120),
        witnesses: patch.witnesses.slice(0, 300),
        ownershipDetails: patch.ownershipDetails.slice(0, 500),
        notes: patch.notes.slice(0, 800),
        syncStatus: 'pending',
        syncError: '',
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'বিনিয়োগের নাম ও বিস্তারিত আপডেট হয়েছে।');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `societies/${SOCIETY_ID}/investments/${investmentId}`
      );
    }
  };

  const handleMarkInvestmentReturned = async (inv: Investment, returnedDate: string) => {
    if (!user || !isApprover) return;
    try {
      await updateDoc(doc(db, 'societies', SOCIETY_ID, 'investments', inv.recordId), {
        status: 'Paid',
        returnedAmount: inv.amount,
        returnedDate,
        notes: inv.notes,
        syncStatus: 'pending',
        syncError: '',
        updatedAt: serverTimestamp(),
      });
      if (settings?.spreadsheetId && hasGoogleToken && isOnline) {
        setConfirmAction({ kind: 'sync_sheet' });
      } else {
        showToast('success', `${inv.title} বিনিয়োগটি ক্লোজ বিনিয়োগ হিসেবে চিহ্নিত হয়েছে।`);
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `societies/${SOCIETY_ID}/investments/${inv.recordId}`
      );
    }
  };

  const handleMarkInvestmentUnpaid = async (inv: Investment) => {
    if (!user || !isApprover) return;
    try {
      await updateDoc(doc(db, 'societies', SOCIETY_ID, 'investments', inv.recordId), {
        status: 'DUE',
        returnedAmount: 0,
        returnedDate: '',
        notes: inv.notes,
        syncStatus: 'pending',
        syncError: '',
        updatedAt: serverTimestamp(),
      });
      if (settings?.spreadsheetId && hasGoogleToken && isOnline) {
        setConfirmAction({ kind: 'sync_sheet' });
      } else {
        showToast('success', `${inv.title} বিনিয়োগটি আবার চলমান বিনিয়োগ করা হয়েছে।`);
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `societies/${SOCIETY_ID}/investments/${inv.recordId}`
      );
    }
  };

  const handleAddTransaction = async (input: {
    type: TransactionType;
    title: string;
    investmentId: string;
    amount: number;
    receiveDate: string;
    handledBy: string;
    notes: string;
  }) => {
    if (!user || !isApprover) return;
    const recordId = `tx_${Date.now()}`;
    try {
      await setDoc(doc(db, 'societies', SOCIETY_ID, 'transactions', recordId), {
        recordId,
        societyId: SOCIETY_ID,
        ownerUid: settings?.ownerUid || user.uid,
        type: input.type,
        title: input.title.trim(),
        investmentId: input.type === 'profit' ? input.investmentId : '',
        amount: Math.round(input.amount),
        receiveDate: input.receiveDate,
        handledBy: input.handledBy.trim(),
        notes: input.notes.trim(),
        status: 'active',
        syncStatus: 'pending',
        syncError: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (settings?.spreadsheetId && hasGoogleToken && isOnline) {
        setConfirmAction({ kind: 'sync_sheet' });
      } else {
        showToast('success', 'আয়/ব্যয় এন্ট্রি সেভ হয়েছে।');
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `societies/${SOCIETY_ID}/transactions/${recordId}`
      );
    }
  };

  const handleUpdateTransaction = async (
    tx: IncomeExpense,
    patch: {
      title: string;
      investmentId: string;
      amount: number;
      receiveDate: string;
      handledBy: string;
      notes: string;
    }
  ) => {
    if (!user || !isApprover) return;
    try {
      await updateDoc(doc(db, 'societies', SOCIETY_ID, 'transactions', tx.recordId), {
        title: patch.title.trim(),
        investmentId: tx.type === 'profit' ? patch.investmentId : '',
        amount: Math.round(patch.amount),
        receiveDate: patch.receiveDate,
        handledBy: patch.handledBy.trim(),
        notes: patch.notes.trim(),
        syncStatus: 'pending',
        syncError: '',
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'লাভ/ব্যয় তথ্য আপডেট হয়েছে।');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `societies/${SOCIETY_ID}/transactions/${tx.recordId}`
      );
    }
  };

  const handleAddDocument = async (input: {
    title: string;
    category: DocumentCategory;
    url: string;
    fileName: string;
    relatedType: DocumentRelation;
    relatedId: string;
    notes: string;
  }) => {
    if (!user || !isApprover) return;
    const recordId = `doc_${Date.now()}`;
    try {
      await setDoc(doc(db, 'societies', SOCIETY_ID, 'documents', recordId), {
        recordId,
        societyId: SOCIETY_ID,
        ownerUid: settings?.ownerUid || user.uid,
        ...input,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'দলিল সফলভাবে সংরক্ষণ করা হয়েছে।');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `societies/${SOCIETY_ID}/documents/${recordId}`
      );
    }
  };

  const handleSavePersonalProfile = async (input: {
    fullName: string;
    designation: string;
    email: string;
    phone: string;
    nid: string;
    bloodGroup: string;
    dateOfBirth: string;
    address: string;
    photoUrl: string;
    bio: string;
  }) => {
    if (!user) return;
    const uid = user.uid;
    const profileRef = doc(db, 'societies', SOCIETY_ID, 'userProfiles', uid);
    try {
      const snap = await getDoc(profileRef);
      if (snap.exists()) {
        await updateDoc(profileRef, {
          ...input,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(profileRef, {
          recordId: uid,
          ownerUid: uid,
          ...input,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Also sync displayName, phone & photoUrl onto SocietyUser card
      await updateDoc(doc(db, 'societies', SOCIETY_ID, 'users', uid), {
        displayName: input.fullName.slice(0, 120),
        phone: input.phone.slice(0, 32),
        photoUrl: input.photoUrl.slice(0, 60000),
        requestedMemberId: societyUser?.requestedMemberId || '',
        updatedAt: serverTimestamp(),
      });

      const resolvedUsername =
        societyUser?.username && isValidUsername(societyUser.username)
          ? normalizeUsername(societyUser.username)
          : deriveDefaultUsername(user.email || input.email, input.fullName);
      await syncLoginDirectoryIndexes({
        uid,
        email: user.email || input.email,
        username: resolvedUsername,
        phone: input.phone.slice(0, 32),
      });

      if (isOwner && input.fullName && input.fullName !== settings?.ownerName) {
        await updateDoc(doc(db, 'societies', SOCIETY_ID), {
          ownerName: input.fullName,
          updatedAt: serverTimestamp(),
        });
      }
      showToast('success', 'আপনার ব্যক্তিগত প্রোফাইল ও ছবি সংরক্ষিত হয়েছে।');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `societies/${SOCIETY_ID}/userProfiles/${uid}`
      );
    }
  };

  // Confirmed Destructive / Mutating Handlers
  const handleConfirmAction = async () => {
    if (!confirmAction || !user) return;
    const uid = user.uid;
    setConfirmBusy(true);
    try {
      if (confirmAction.kind === 'sync_sheet') {
        setConfirmAction(null);
        await executeFullSheetSync();
        return;
      }

      if (confirmAction.kind === 'cancel_payment') {
        const p = confirmAction.payment;
        await updateDoc(doc(db, 'societies', SOCIETY_ID, 'payments', p.recordId), {
          status: 'cancelled',
          syncStatus: 'pending',
          syncError: '',
          updatedAt: serverTimestamp(),
        });
        setConfirmAction(null);
        if (settings?.spreadsheetId && hasGoogleToken && isOnline) {
          setConfirmAction({ kind: 'sync_sheet' });
        } else {
          showToast('success', 'পেমেন্টটি বাতিল করা হয়েছে (রেকর্ড সংরক্ষিত আছে)।');
        }
        return;
      }

      if (confirmAction.kind === 'cancel_tx') {
        const tx = confirmAction.tx;
        await updateDoc(doc(db, 'societies', SOCIETY_ID, 'transactions', tx.recordId), {
          status: 'cancelled',
          syncStatus: 'pending',
          syncError: '',
          updatedAt: serverTimestamp(),
        });
        setConfirmAction(null);
        showToast('success', 'এন্ট্রিটি বাতিল করা হয়েছে।');
        return;
      }

      if (confirmAction.kind === 'delete_doc') {
        await deleteDoc(
          doc(db, 'societies', SOCIETY_ID, 'documents', confirmAction.docItem.recordId)
        );
        setConfirmAction(null);
        showToast('success', 'দলিল মুছে ফেলা হয়েছে।');
        return;
      }

      if (confirmAction.kind === 'mark_inv_paid') {
        const inv = confirmAction.inv;
        setConfirmAction(null);
        await handleMarkInvestmentReturned(inv, new Date().toISOString().slice(0, 10));
        return;
      }

      if (confirmAction.kind === 'mark_inv_unpaid') {
        const inv = confirmAction.inv;
        setConfirmAction(null);
        await handleMarkInvestmentUnpaid(inv);
        return;
      }

      if (confirmAction.kind === 'restore_backup') {
        const b = confirmAction.backup;
        // Commit members FIRST so payments rules' exists(.../members/...) check succeeds
        if ((b.members || []).length > 0) {
          const membersBatch = writeBatch(db);
          for (const m of b.members || []) {
            membersBatch.set(doc(db, 'societies', SOCIETY_ID, 'members', m.recordId), {
              ...m,
              societyId: SOCIETY_ID,
              ownerUid: settings?.ownerUid || uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await membersBatch.commit();
        }

        const batch = writeBatch(db);
        for (const p of b.payments || []) {
          batch.set(doc(db, 'societies', SOCIETY_ID, 'payments', p.recordId), {
            ...p,
            societyId: SOCIETY_ID,
            ownerUid: settings?.ownerUid || uid,
            submittedByUid: p.submittedByUid || uid,
            submittedByName: (p.submittedByName || currentUserDisplayName).slice(0, 120),
            approvedByUid: p.approvedByUid || uid,
            approvedByName: (p.approvedByName || currentUserDisplayName).slice(0, 120),
            approvedAt: p.approvedAt || '',
            rejectionReason: p.rejectionReason || '',
            syncStatus: 'pending',
            syncError: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        for (const i of b.investments || []) {
          batch.set(doc(db, 'societies', SOCIETY_ID, 'investments', i.recordId), {
            ...i,
            societyId: SOCIETY_ID,
            ownerUid: settings?.ownerUid || uid,
            syncStatus: 'pending',
            syncError: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        for (const t of b.transactions || []) {
          batch.set(doc(db, 'societies', SOCIETY_ID, 'transactions', t.recordId), {
            ...t,
            societyId: SOCIETY_ID,
            ownerUid: settings?.ownerUid || uid,
            syncStatus: 'pending',
            syncError: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        for (const d of b.documents || []) {
          batch.set(doc(db, 'societies', SOCIETY_ID, 'documents', d.recordId), {
            ...d,
            societyId: SOCIETY_ID,
            ownerUid: settings?.ownerUid || uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        batch.update(doc(db, 'societies', SOCIETY_ID), {
          seeded: true,
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
        setConfirmAction(null);
        showToast('success', 'ব্যাকআপ থেকে সমস্ত হিসাব পুনরুদ্ধার করা হয়েছে।');
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'অপারেশন ব্যর্থ হয়েছে।');
      setConfirmAction(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  if (!user || !gatePassed || (isOwner && !settings)) {
    return (
      <LoginGate
        user={user}
        authLoading={authLoading}
        societyUser={societyUser}
        societyNotReady={societyNotReady}
        profileLoadError={profileLoadError}
        onRetryProfile={() => {
          setProfileLoadError(null);
          setNetworkRetryNonce((n) => n + 1);
        }}
        settings={settings}
        pinUnlocked={pinUnlocked}
        onLookupAccountHint={handleLookupAccountHint}
        onEmailPasswordSignIn={handleEmailPasswordSignIn}
        onEmailPasswordRegister={handleEmailPasswordRegister}
        onSendPasswordReset={handleSendPasswordReset}
        onVerifyResetCode={handleVerifyResetCode}
        onConfirmPasswordReset={handleConfirmPasswordReset}
        onResendVerificationEmail={handleResendVerificationEmail}
        onReloadAuthUser={handleReloadAuthUser}
        onSignOut={handleSignOut}
        onPinVerified={() => setPinUnlocked(true)}
        onPinSetup={handlePinSetup}
        onPinFailedAttempt={handlePinFailedAttempt}
        onPinResetAttempts={handlePinResetAttempts}
        onUpdatePendingInfo={handleUpdatePendingInfo}
        errorMsg={authError}
      />
    );
  }

  const confirmModalCopy = (() => {
    if (!confirmAction) return null;
    if (confirmAction.kind === 'sync_sheet') {
      return {
        title: 'Google Sheet আপডেট নিশ্চিত করুন',
        description: `আপনার "${settings?.spreadsheetTitle || 'IDS Google Sheet'}" শিটের ৬টি ট্যাব (Members, Payments_Deposits, Investments, Expenses_Income, Summary, Sync_Log) বর্তমান অ্যাপের অনুমোদিত হিসাব দিয়ে আপডেট করা হবে।`,
        confirmLabel: 'Google Sheet সিঙ্ক করুন',
        destructive: false,
      };
    }
    if (confirmAction.kind === 'cancel_payment') {
      return {
        title: 'পেমেন্ট রিমোভ / বাতিল করবেন?',
        description: `আপনি কি ${confirmAction.payment.memberName}-এর এই পেমেন্টটি রিমোভ (বাতিল) করতে চাচ্ছেন? রেকর্ডটি সংরক্ষিত থাকবে, তবে মোট হিসাব থেকে বাদ যাবে।`,
        confirmLabel: 'হ্যাঁ, বাতিল করুন',
        destructive: true,
      };
    }
    if (confirmAction.kind === 'cancel_tx') {
      return {
        title: 'লাভ / ব্যয় রিমোভ / বাতিল করবেন?',
        description: `আপনি কি "${confirmAction.tx.title}" এন্ট্রিটি রিমোভ (বাতিল) করতে চাচ্ছেন?`,
        confirmLabel: 'হ্যাঁ, বাতিল করুন',
        destructive: true,
      };
    }
    if (confirmAction.kind === 'delete_doc') {
      return {
        title: 'দলিল রিমোভ / ডিলিট করবেন?',
        description: `আপনি কি "${confirmAction.docItem.title}" দলিলটি স্থায়ীভাবে রিমোভ / ডিলিট করতে চাচ্ছেন?`,
        confirmLabel: 'হ্যাঁ, ডিলিট করুন',
        destructive: true,
      };
    }
    if (confirmAction.kind === 'mark_inv_paid') {
      return {
        title: 'বিনিয়োগটি ক্লোজ বিনিয়োগ করবেন?',
        description: `আপনি কি "${confirmAction.inv.title}" বিনিয়োগটি আসল ফেরত (ক্লোজ বিনিয়োগ) হিসেবে চিহ্নিত করতে চাচ্ছেন?`,
        confirmLabel: 'হ্যাঁ, ক্লোজ বিনিয়োগ করুন',
        destructive: false,
      };
    }
    if (confirmAction.kind === 'mark_inv_unpaid') {
      return {
        title: 'বিনিয়োগটি চলমান বিনিয়োগ করবেন?',
        description: `আপনি কি "${confirmAction.inv.title}" বিনিয়োগটি ক্লোজ বিনিয়োগ থেকে পরিবর্তন করে আবার চলমান বিনিয়োগ করতে চাচ্ছেন?`,
        confirmLabel: 'হ্যাঁ, চলমান বিনিয়োগ করুন',
        destructive: true,
      };
    }
    return {
      title: 'ব্যাকআপ থেকে রিস্টোর করবেন?',
      description: 'নির্বাচিত JSON ব্যাকআপ ফাইলের সমস্ত সদস্য, পেমেন্ট, ইনভেস্টমেন্ট, আয়-ব্যয় এবং দলিল আপনার বর্তমান ডেটাবেজে পুনরুদ্ধার করা হবে।',
      confirmLabel: 'রিস্টোর করুন',
      destructive: false,
    };
  })();

  const defaultRoleDesignation =
    userRole === 'owner'
      ? 'Super Admin'
      : userRole === 'admin'
        ? 'Admin (IDS)'
        : userRole === 'accounts'
          ? 'অ্যাকাউন্টস দায়িত্বপ্রাপ্ত (IDS)'
          : 'সম্মানিত সদস্য (IDS)';

  return (
    <div className="min-h-dvh vs-canvas flex flex-col">
      <OfflineIndicator />
      <TopBar
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        userRole={userRole}
        memberAllowedTabs={memberAllowedTabs}
        pendingSyncCount={kpis.pendingSyncCount}
        pendingApprovalCount={kpis.pendingApprovalCount}
        hasGoogleToken={hasGoogleToken}
        isSyncing={isSyncing}
        onQuickSync={requestSyncNow}
        isGoogleAuth={isGoogleAuth}
        onLockOrSignOut={() => {
          if (userRole === 'owner' && !isGoogleAuth) setPinUnlocked(false);
          else handleSignOut();
        }}
        ownerPhotoUrl={ownerProfile?.photoUrl || societyUser?.photoUrl || user.photoURL || ''}
        ownerName={currentUserDisplayName}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-16 right-4 z-50 max-w-sm">
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-medium shadow-md flex items-start gap-2 ${
              toast.kind === 'success'
                ? 'bg-emerald-950 text-white border-emerald-900'
                : 'bg-rose-900 text-white border-rose-800'
            }`}
          >
            {toast.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      <div className="flex-1 flex items-start">
        <SideNav
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          userRole={userRole}
          memberAllowedTabs={memberAllowedTabs}
          pendingSyncCount={kpis.pendingSyncCount}
          pendingApprovalCount={kpis.pendingApprovalCount}
          pendingUsersCount={pendingUsersCount}
          onQuickSync={requestSyncNow}
          isGoogleAuth={isGoogleAuth}
          onLockOrSignOut={() => {
            if (userRole === 'owner' && !isGoogleAuth) setPinUnlocked(false);
            else handleSignOut();
          }}
        />

        <main className="flex-1 min-w-0 max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-5 pb-10">
          <Suspense
            fallback={
              <div className="vs-glossy-card rounded-2xl p-8 text-center text-xs font-medium text-slate-500">
                প্যানেল লোড হচ্ছে...
              </div>
            }
          >
          {activeTab === 'dashboard' && (
            <DashboardView
              userRole={userRole}
              linkedMemberId={societyUser?.linkedMemberId}
              memberAllowedTabs={memberAllowedTabs}
              settings={settings}
              kpis={kpis}
              members={members}
              payments={payments}
              investments={investments}
              transactions={transactions}
              isSyncing={isSyncing}
              hasGoogleToken={hasGoogleToken}
              seeding={seeding}
              onSeedRealData={handleSeedRealData}
              onNavigate={setActiveTab}
              onQuickPayMember={(mId, monthKey) => {
                setPreselectedMemberId(mId);
                setPreselectedMonth(monthKey);
                setActiveTab('payment');
              }}
              onTriggerSync={requestSyncNow}
              onReconnectGoogle={handleConnectGoogleSheets}
            />
          )}

          {activeTab === 'payment' && (
            <PaymentEntryView
              userRole={userRole}
              linkedMemberId={societyUser?.linkedMemberId}
              members={members}
              payments={payments}
              preselectedMemberId={preselectedMemberId}
              preselectedMonth={preselectedMonth}
              onSavePayment={handleSavePayment}
              onRequestCancelPayment={(payment) =>
                setConfirmAction({ kind: 'cancel_payment', payment })
              }
            />
          )}

          {activeTab === 'accounts_queue' && isApprover && (
            <AccountsApprovalView
              payments={payments}
              onApprovePayment={handleApprovePayment}
              onRejectPayment={handleRejectPayment}
            />
          )}

          {activeTab === 'members' && (
            <MembersView
              canManageMembers={isApprover}
              linkedMemberId={societyUser?.linkedMemberId}
              canSubmitPayment={isApprover || memberAllowedTabs.includes('payment')}
              members={members}
              payments={payments}
              onAddMember={handleAddMember}
              onUpdateMember={handleUpdateMember}
              onQuickPayMember={(mId, monthKey) => {
                setPreselectedMemberId(mId);
                setPreselectedMonth(monthKey);
                setActiveTab('payment');
              }}
            />
          )}

          {activeTab === 'investments' && (
            <InvestmentsView
              canManageLedger={isApprover}
              investments={investments}
              transactions={transactions}
              documents={documents}
              members={members}
              onAddInvestment={handleAddInvestment}
              onUpdateInvestment={handleUpdateInvestment}
              onRequestMarkInvestmentReturned={(inv) =>
                setConfirmAction({ kind: 'mark_inv_paid', inv })
              }
              onRequestMarkInvestmentUnpaid={(inv) =>
                setConfirmAction({ kind: 'mark_inv_unpaid', inv })
              }
              onAddTransaction={handleAddTransaction}
              onUpdateTransaction={handleUpdateTransaction}
              onRequestCancelTransaction={(tx) =>
                setConfirmAction({ kind: 'cancel_tx', tx })
              }
              onAddDocument={handleAddDocument}
              onRequestDeleteDocument={(docItem) =>
                setConfirmAction({ kind: 'delete_doc', docItem })
              }
            />
          )}

          {activeTab === 'reports' && isApprover && settings && (
            <ReportsSyncView
              isOwner={isOwner}
              canManageApk={isAdminOrOwner}
              isGoogleAuth={isGoogleAuth}
              settings={settings}
              members={members}
              payments={payments}
              investments={investments}
              transactions={transactions}
              documents={documents}
              syncLogs={syncLogs}
              hasGoogleToken={hasGoogleToken}
              googleAccountEmail={googleAccountEmail}
              workspaceConnectError={workspaceConnectError}
              isSyncing={isSyncing}
              onGetAccessToken={getAccessToken}
              onWorkspaceUnauthorized={handleWorkspaceUnauthorized}
              onClearWorkspaceError={() => setWorkspaceConnectError(null)}
              onCreateNewSheet={handleCreateNewSheet}
              onConnectExistingSheet={handleConnectExistingSheet}
              onRequestSyncNow={requestSyncNow}
              onApplySheetSnapshot={isOwner ? handleApplySheetSnapshot : undefined}
              onReconnectGoogle={handleConnectGoogleSheets}
              onRequestRestoreBackup={(backup) =>
                setConfirmAction({ kind: 'restore_backup', backup })
              }
              onChangePin={handleChangePin}
              onSignOut={handleSignOut}
            />
          )}

          {activeTab === 'roles' && isAdminOrOwner && (
            <RoleManagementView
              isOwner={isOwner}
              users={societyUsers}
              invites={roleInvites}
              members={members}
              memberAllowedTabs={memberAllowedTabs}
              onUpdateMemberTabs={handleUpdateMemberTabs}
              onUpdateUserAccess={handleUpdateUserAccess}
              onCreateInvite={handleCreateInvite}
              onDeleteInvite={handleDeleteInvite}
            />
          )}

          {activeTab === 'profile' && (
            <PersonalProfileView
              defaultDisplayName={currentUserDisplayName}
              defaultDesignation={defaultRoleDesignation}
              userEmail={user.email || ''}
              userPhotoFallback={societyUser?.photoUrl || user.photoURL || ''}
              profile={ownerProfile}
              onSaveProfile={handleSavePersonalProfile}
            />
          )}
          </Suspense>
        </main>
      </div>

      {confirmModalCopy && (
        <ConfirmModal
          open={!!confirmAction}
          title={confirmModalCopy.title}
          description={confirmModalCopy.description}
          confirmLabel={confirmModalCopy.confirmLabel}
          destructive={confirmModalCopy.destructive}
          busy={confirmBusy}
          onConfirm={handleConfirmAction}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </div>
  );
}
