import React, { useEffect, useState } from 'react';
import {
  Lock,
  ShieldCheck,
  AlertCircle,
  LogOut,
  Clock,
  Ban,
  CheckCircle2,
  UserPlus,
  LogIn,
  Eye,
  EyeOff,
  Phone,
  Mail,
  KeyRound,
  ArrowLeft,
  Search,
  AtSign,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  createMathChallenge,
  hashPin,
  isLikelyPhone,
  isValidUsername,
  normalizeUsername,
} from '../lib/security';
import { toBanglaDigits } from '../data/banks';
import { LanguageToggle, useLanguage } from '../contexts/LanguageContext';
import {
  isSuperOwnerEmail,
  type AccountLookupHint,
  type LedgerSettings,
  type SocietyUser,
} from '../types/ids';

export interface RegistrationPayload {
  username?: string;
  displayName: string;
  phone: string;
  fatherName: string;
  presentAddress: string;
  requestedMemberId: string;
}

export interface EmailRegistrationPayload extends RegistrationPayload {
  username: string;
  email: string;
  password: string;
}

export interface PasswordResetResult {
  hint: AccountLookupHint;
  sentVia: 'email' | 'mobile';
}

interface LoginGateProps {
  user: User | null;
  authLoading: boolean;
  societyUser: SocietyUser | null;
  societyNotReady: boolean;
  profileLoadError?: string | null;
  onRetryProfile?: () => void;
  settings: LedgerSettings | null;
  pinUnlocked: boolean;
  onLookupAccountHint: (identifier: string) => Promise<AccountLookupHint | null>;
  onGoogleSignIn: (loginHint?: string) => Promise<void>;
  onEmailPasswordSignIn: (identifier: string, password: string) => Promise<void>;
  onEmailPasswordRegister: (payload: EmailRegistrationPayload) => Promise<void>;
  onSendPasswordReset: (input: {
    identifier: string;
    usernameContext?: string;
  }) => Promise<PasswordResetResult>;
  onVerifyResetCode: (oobCode: string) => Promise<string>;
  onConfirmPasswordReset: (oobCode: string, newPassword: string) => Promise<void>;
  onResendVerificationEmail: () => Promise<void>;
  onReloadAuthUser: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
  onPinVerified: () => void;
  onPinSetup: (pinHash: string) => Promise<void>;
  onPinFailedAttempt: (attempts: number, lockedUntilMs: number) => Promise<void>;
  onPinResetAttempts: () => Promise<void>;
  onUpdatePendingInfo: (patch: RegistrationPayload) => Promise<void>;
  errorMsg: string | null;
}

const MAX_PIN_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const SEEDED_MEMBER_OPTIONS = [
  { recordId: 'mem_01', name: 'Israfil Mia' },
  { recordId: 'mem_02', name: 'Azad Hassain' },
  { recordId: 'mem_03', name: 'Abul Kalam Azad' },
  { recordId: 'mem_04', name: 'Nayem Hasan' },
  { recordId: 'mem_05', name: 'Rony Ahmed' },
  { recordId: 'mem_06', name: 'Al Emran' },
  { recordId: 'mem_07', name: 'M.A Kayum' },
  { recordId: 'mem_08', name: 'Mehedy Hasan Suzon' },
  { recordId: 'mem_09', name: 'Amanullah Aman' },
  { recordId: 'mem_10', name: 'Sahadat Hossan Shourave' },
  { recordId: 'mem_11', name: 'Mazharul Islam Anik' },
  { recordId: 'mem_12', name: 'Nishat Parvez Topu' },
  { recordId: 'mem_13', name: 'Israfil Mia (2)' },
];

const EMAIL_PATTERN = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const ENGLISH_NAME_PATTERN = /^[A-Za-z][A-Za-z.\s'-]{1,119}$/;

export const LoginGate: React.FC<LoginGateProps> = ({
  user,
  authLoading,
  societyUser,
  societyNotReady,
  profileLoadError = null,
  onRetryProfile,
  settings,
  pinUnlocked,
  onLookupAccountHint,
  onGoogleSignIn,
  onEmailPasswordSignIn,
  onEmailPasswordRegister,
  onSendPasswordReset,
  onVerifyResetCode,
  onConfirmPasswordReset,
  onResendVerificationEmail,
  onReloadAuthUser,
  onSignOut,
  onPinVerified,
  onPinSetup,
  onPinFailedAttempt,
  onPinResetAttempts,
  onUpdatePendingInfo,
  errorMsg,
}) => {
  const { tr } = useLanguage();
  const [portalMode, setPortalMode] = useState<'login' | 'register'>('login');
  const [signingIn, setSigningIn] = useState(false);

  // Username / Email + Password Login state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Forgot Password & Masked Hint Recovery state
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [hintLookupInput, setHintLookupInput] = useState('');
  const [lookingUpHint, setLookingUpHint] = useState(false);
  const [accountHint, setAccountHint] = useState<AccountLookupHint | null>(null);
  const [hintChecked, setHintChecked] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [sendingReset, setSendingReset] = useState(false);
  const [resetSentMsg, setResetSentMsg] = useState<string | null>(null);
  const [oobResetCode, setOobResetCode] = useState<string | null>(null);
  const [oobResetEmail, setOobResetEmail] = useState('');
  const [verifyingOob, setVerifyingOob] = useState(false);
  const [newResetPassword, setNewResetPassword] = useState('');
  const [confirmNewResetPassword, setConfirmNewResetPassword] = useState('');
  const [showNewResetPassword, setShowNewResetPassword] = useState(false);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);
  const [verifyingEmailAction, setVerifyingEmailAction] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  // Registration form fields
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regFatherName, setRegFatherName] = useState('');
  const [regPresentAddress, setRegPresentAddress] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regMemberId, setRegMemberId] = useState('');

  // PIN gate state (Super Admin only)
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [mathChallenge, setMathChallenge] = useState(() => createMathChallenge());
  const [mathInput, setMathInput] = useState('');
  const [rememberDevice, setRememberDevice] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Pending verification screen editor
  const [reqUsername, setReqUsername] = useState('');
  const [reqName, setReqName] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqFatherName, setReqFatherName] = useState('');
  const [reqPresentAddress, setReqPresentAddress] = useState('');
  const [reqMemberId, setReqMemberId] = useState('');
  const [savingReq, setSavingReq] = useState(false);
  const [reqSavedMsg, setReqSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (societyUser) {
      setReqUsername(societyUser.username || '');
      setReqName(societyUser.displayName || user?.displayName || '');
      setReqPhone(societyUser.phone || '');
      setReqFatherName(societyUser.fatherName || '');
      setReqPresentAddress(societyUser.presentAddress || '');
      setReqMemberId(societyUser.requestedMemberId || '');
    }
  }, [societyUser, user?.displayName]);

  // Auto-fill remembered device PIN only if owner explicitly opted in on this device
  useEffect(() => {
    if (user && settings?.pinHash && !pinUnlocked && societyUser?.role === 'owner') {
      const saved = window.localStorage.getItem(`ids_saved_pin_${user.uid}`);
      if (saved) {
        setPin(saved);
        setRememberDevice(true);
      }
    }
  }, [user, settings?.pinHash, pinUnlocked, societyUser?.role]);

  useEffect(() => {
    if (typeof window === 'undefined' || user) return;
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const code = params.get('oobCode');
    if (mode !== 'resetPassword' || !code) return;

    let cancelled = false;
    setVerifyingOob(true);
    setLocalError(null);
    onVerifyResetCode(code)
      .then((emailAddr) => {
        if (cancelled) return;
        setOobResetCode(code);
        setOobResetEmail(emailAddr);
        setPortalMode('login');
        setShowForgotPassword(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLocalError(
          err instanceof Error
            ? err.message
            : 'পাসওয়ার্ড রিসেট লিংকটি মেয়াদোত্তীর্ণ বা সঠিক নয়।'
        );
      })
      .finally(() => {
        if (!cancelled) setVerifyingOob(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, onVerifyResetCode]);

  const handleLookupHints = async (rawValue?: string) => {
    const queryValue = (rawValue ?? hintLookupInput).trim();
    if (!queryValue) {
      setLocalError('হিন্ট দেখতে ইউজারনেম, মোবাইল নম্বর অথবা ইমেইল লিখুন।');
      return;
    }
    setLocalError(null);
    setLookingUpHint(true);
    setHintChecked(false);
    try {
      const hint = await onLookupAccountHint(queryValue);
      setAccountHint(hint);
      setHintChecked(true);
      if (!hint) {
        setLocalError('এই তথ্যের সাথে মিল থাকা কোনো অ্যাকাউন্ট পাওয়া যায়নি।');
      }
    } finally {
      setLookingUpHint(false);
    }
  };

  const handleGoogleLogin = async (loginHint?: string) => {
    setLocalError(null);
    setResetSuccessMsg(null);
    setSigningIn(true);
    try {
      await onGoogleSignIn(loginHint);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Google / Gmail লগইন সম্পন্ন করা যায়নি।'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setResetSuccessMsg(null);
    const trimmed = loginIdentifier.trim();
    if (!trimmed) {
      setLocalError('ইউজারনেম অথবা ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (trimmed.includes('@') && !EMAIL_PATTERN.test(trimmed.toLowerCase())) {
      setLocalError('সঠিক ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (!trimmed.includes('@') && !isValidUsername(trimmed)) {
      setLocalError('সঠিক ইউজারনেম (কমপক্ষে ৩ অক্ষর) অথবা ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (!loginPassword) {
      setLocalError('পাসওয়ার্ড লিখুন।');
      return;
    }

    setSigningIn(true);
    try {
      await onEmailPasswordSignIn(trimmed, loginPassword);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'ইউজারনেম/ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setResetSentMsg(null);
    const trimmed = resetIdentifier.trim();
    if (!trimmed) {
      setLocalError('আপনার নিবন্ধিত মোবাইল নম্বর অথবা পূর্ণ ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (trimmed.includes('@') && !EMAIL_PATTERN.test(trimmed.toLowerCase())) {
      setLocalError('সঠিক পূর্ণ ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (!trimmed.includes('@') && !isLikelyPhone(trimmed)) {
      setLocalError('সঠিক মোবাইল নম্বর (যেমন 017XXXXXXXX) অথবা পূর্ণ ইমেইল ঠিকানা লিখুন।');
      return;
    }

    setSendingReset(true);
    try {
      const usernameContext =
        accountHint?.usernameKey ||
        (!hintLookupInput.includes('@') && !isLikelyPhone(hintLookupInput)
          ? hintLookupInput.trim()
          : '');
      const result = await onSendPasswordReset({
        identifier: trimmed,
        usernameContext: usernameContext || undefined,
      });
      setAccountHint(result.hint);
      setHintChecked(true);
      const maskedTarget = result.hint.maskedEmail || 'আপনার নিবন্ধিত ইমেইল';
      setResetSentMsg(
        result.sentVia === 'mobile'
          ? `আপনার মোবাইল নম্বর যাচাই হয়েছে! নিরাপত্তার জন্য নিবন্ধিত ইমেইলে (${maskedTarget}) পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। ইনবক্স বা Spam ফোল্ডারের লিংকে ক্লিক করলেই নতুন পাসওয়ার্ড সেট করার অপশন পাবেন।`
          : `আপনার ইমেইলে (${maskedTarget}) পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। ইনবক্স বা Spam ফোল্ডার থেকে লিংকে ক্লিক করলেই নতুন পাসওয়ার্ড সেট করার অপশন পাবেন।`
      );
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'পাসওয়ার্ড রিসেট লিংক পাঠাতে সমস্যা হয়েছে।'
      );
    } finally {
      setSendingReset(false);
    }
  };

  const handleConfirmResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oobResetCode) return;
    setLocalError(null);

    if (newResetPassword.length < 6) {
      setLocalError('নতুন পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।');
      return;
    }
    if (newResetPassword !== confirmNewResetPassword) {
      setLocalError('দুটি পাসওয়ার্ড মেলেনি। অনুগ্রহ করে একই পাসওয়ার্ড ২ বার লিখুন।');
      return;
    }

    setSendingReset(true);
    try {
      await onConfirmPasswordReset(oobResetCode, newResetPassword);
      if (oobResetEmail) {
        setLoginIdentifier(oobResetEmail);
      }
      setOobResetCode(null);
      setOobResetEmail('');
      setNewResetPassword('');
      setConfirmNewResetPassword('');
      setShowForgotPassword(false);
      setResetSuccessMsg(
        'নতুন পাসওয়ার্ড সফলভাবে সেট হয়েছে! এখন ইউজারনেম/ইমেইল ও নতুন পাসওয়ার্ড দিয়ে লগইন করুন।'
      );
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'নতুন পাসওয়ার্ড সেট করতে সমস্যা হয়েছে।'
      );
    } finally {
      setSendingReset(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const trimmedName = regName.trim();
    const normalizedUsername = normalizeUsername(regUsername);
    const trimmedEmail = regEmail.trim().toLowerCase();
    const trimmedPhone = regPhone.trim();
    const trimmedFather = regFatherName.trim();
    const trimmedAddress = regPresentAddress.trim();

    if (!trimmedName || !ENGLISH_NAME_PATTERN.test(trimmedName)) {
      setLocalError('অনুগ্রহ করে Full Name ইংরেজিতে (English letters) লিখুন।');
      return;
    }
    if (!isValidUsername(normalizedUsername)) {
      setLocalError(
        'ইউজারনেম ৩–৩২ অক্ষরের হতে হবে (ইংরেজি ছোট হাতের অক্ষর, সংখ্যা, ডট, আন্ডারস্কোর বা হাইফেন)।'
      );
      return;
    }
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setLocalError('সঠিক Email ঠিকানা লিখুন।');
      return;
    }
    if (!trimmedPhone || trimmedPhone.replace(/\D+/g, '').length < 7) {
      setLocalError('সঠিক মোবাইল নম্বর লিখুন।');
      return;
    }
    if (!trimmedFather) {
      setLocalError('পিতার নাম (Father Name) লিখুন।');
      return;
    }
    if (!trimmedAddress) {
      setLocalError('বর্তমান ঠিকানা (Present Address) লিখুন।');
      return;
    }
    if (regPassword.length < 6) {
      setLocalError('পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setLocalError('দুটি পাসওয়ার্ড মেলেনি। অনুগ্রহ করে একই পাসওয়ার্ড ২ বার লিখুন।');
      return;
    }

    setSigningIn(true);
    try {
      await onEmailPasswordRegister({
        username: normalizedUsername,
        displayName: trimmedName,
        email: trimmedEmail,
        phone: trimmedPhone,
        fatherName: trimmedFather,
        presentAddress: trimmedAddress,
        password: regPassword,
        requestedMemberId: regMemberId,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'রেজিস্ট্রেশন সম্পন্ন করতে সমস্যা হয়েছে।');
    } finally {
      setSigningIn(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-dvh bg-[#460a4a] flex items-center justify-center p-6">
        <div className="bg-[#510b3d] border border-white rounded-3xl px-8 py-7 text-center space-y-3">
          <div className="ids-logo-anim ids-logo-sheen w-20 h-20 rounded-3xl bg-white border border-slate-200/80 p-1.5 mx-auto shadow-md flex items-center justify-center">
            <img
              src="/assets/aistudio/IMG-20261209-WA0001_ce3c8589.jpg"
              alt="IDS Logo"
              loading="eager"
              fetchPriority="high"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain rounded-2xl"
            />
          </div>
          <p className="ids-text-anim-1 text-xl font-display font-black tracking-tight text-[#20540a]">IDS · আইডিএস</p>
          <p className="ids-text-anim-2 text-xs text-[#510b0e] font-bold">হিসাব পোর্টাল লোড হচ্ছে...</p>
          <button
            type="button"
            onClick={onSignOut}
            className="mt-2 min-h-[38px] px-4 rounded-xl bg-white/95 text-slate-900 text-xs font-semibold shadow-sm"
          >
            লগইন পেজে যান
          </button>
        </div>
      </div>
    );
  }

  // Step 1: Login & New Member Registration Portal
  if (!user) {
    return (
      <div className="min-h-dvh vs-canvas flex items-center justify-center p-4 sm:p-6">
        <div className="vs-glossy-card w-full max-w-md rounded-3xl overflow-hidden">
          <div className="h-1.5 w-full bg-gradient-to-r from-sky-600 via-emerald-700 to-amber-500" />

          <div className="p-6 sm:p-8 space-y-5">
            <div className="flex justify-end -mt-1 -mb-3">
              <LanguageToggle compact />
            </div>

            <div className="text-center space-y-2.5">
              <div className="ids-logo-anim ids-logo-sheen w-24 h-24 rounded-3xl bg-white border border-slate-200/90 p-2 mx-auto shadow-md ring-4 ring-white/80 flex items-center justify-center">
                <img
                  src="/assets/aistudio/IMG-20261209-WA0001_ce3c8589.jpg"
                  alt="IDS — Islampara Development Society Logo"
                  loading="eager"
                  fetchPriority="high"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain rounded-2xl"
                />
              </div>

              <div className="space-y-1">
                <h1 className="ids-text-anim-1 text-3xl font-display font-black tracking-tight text-slate-950">
                  {tr('IDS · আইডিএস', 'IDS')}
                </h1>
                <p className="ids-text-anim-2 text-sm font-semibold text-emerald-900">
                  {tr('আইডিএস · Islampara Development Society', 'Islampara Development Society')}
                </p>
                <p className="ids-text-anim-3 text-xs text-slate-500">
                  {tr(
                    'প্রতিষ্ঠিত ২০২৪ · সদস্য, অ্যাকাউন্টস, Admin ও Super Admin পোর্টাল',
                    'Est. 2024 · Member, Accounts, Admin & Super Admin Portal'
                  )}
                </p>
              </div>
            </div>

            {/* Login vs Registration Switcher */}
            <div className="vs-glossy-segment grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  setPortalMode('login');
                  setLocalError(null);
                }}
                className={`min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  portalMode === 'login'
                    ? 'vs-glossy-option-active'
                    : 'vs-glossy-option text-slate-700'
                }`}
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>{tr('লগইন', 'Login')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPortalMode('register');
                  setLocalError(null);
                }}
                className={`min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  portalMode === 'register'
                    ? 'vs-glossy-option-active'
                    : 'vs-glossy-option text-slate-700'
                }`}
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>{tr('নতুন রেজিস্ট্রেশন', 'Register')}</span>
              </button>
            </div>

            {portalMode === 'login' ? (
              <div className="ids-panel-anim space-y-4">
                {verifyingOob && (
                  <div className="ids-panel-anim rounded-xl bg-emerald-50/80 border border-emerald-200 p-4 text-xs font-medium text-emerald-900 text-center">
                    পাসওয়ার্ড রিসেট লিংক যাচাই করা হচ্ছে...
                  </div>
                )}

                {oobResetCode && (
                  <form
                    onSubmit={handleConfirmResetSubmit}
                    className="ids-panel-anim space-y-3"
                  >
                    <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 p-3 text-xs text-emerald-950 space-y-0.5">
                      <p className="font-bold flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 shrink-0" />
                        <span>নতুন পাসওয়ার্ড সেট করুন</span>
                      </p>
                      {oobResetEmail && (
                        <p className="text-[11px] text-emerald-800 truncate">
                          অ্যাকাউন্ট: {oobResetEmail}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        নতুন পাসওয়ার্ড (New Password) *
                      </label>
                      <div className="relative">
                        <input
                          type={showNewResetPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={newResetPassword}
                          onChange={(e) => setNewResetPassword(e.target.value)}
                          placeholder="কমপক্ষে ৬ অক্ষর"
                          className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewResetPassword((prev) => !prev)}
                          aria-label={showNewResetPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                          className="vs-glossy-option absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900"
                        >
                          {showNewResetPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        পাসওয়ার্ড নিশ্চিত করুন (Confirm Password) *
                      </label>
                      <input
                        type={showNewResetPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmNewResetPassword}
                        onChange={(e) => setConfirmNewResetPassword(e.target.value)}
                        placeholder="পুনরায় নতুন পাসওয়ার্ড দিন"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={sendingReset}
                      className="vs-glossy-option-active w-full min-h-[46px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>{sendingReset ? 'সেভ হচ্ছে...' : 'নতুন পাসওয়ার্ড সেট করুন'}</span>
                    </button>
                  </form>
                )}

                {!oobResetCode && showForgotPassword && (
                  <div className="ids-panel-anim space-y-3.5">
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                        <span>পাসওয়ার্ড পুনরুদ্ধার (Forgot Password)</span>
                      </p>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        প্রথমে ইউজারনেম লিখে হিন্ট দেখে নিন, অথবা সরাসরি আপনার নিবন্ধিত <strong>মোবাইল নম্বর</strong> কিংবা <strong>পূর্ণ ইমেইল</strong> লিখে সাবমিট করুন। নিরাপত্তার জন্য আপনার নিবন্ধিত ইমেইলে রিসেট লিংক পাঠানো হবে, সেখান থেকে নতুন পাসওয়ার্ড সেট করতে পারবেন।
                      </p>
                    </div>

                    {/* Optional Account Hint Lookup */}
                    <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 p-3 space-y-2">
                      <label className="block text-[11px] font-semibold text-slate-700">
                        হিন্ট দেখুন (Username / Mobile / Email)
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={hintLookupInput}
                          onChange={(e) => setHintLookupInput(e.target.value)}
                          placeholder="যেমন: mehedy"
                          className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                        />
                        <button
                          type="button"
                          onClick={() => handleLookupHints()}
                          disabled={lookingUpHint}
                          className="vs-glossy-option min-h-[40px] px-3 rounded-xl text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          <Search className="w-3.5 h-3.5" />
                          <span>{lookingUpHint ? 'খুঁজছে...' : 'হিন্ট'}</span>
                        </button>
                      </div>

                      {hintChecked && accountHint && (
                        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-[11px] text-emerald-950 space-y-1">
                          {accountHint.usernameKey && (
                            <p className="font-bold">ইউজারনেম: {accountHint.usernameKey}</p>
                          )}
                          {accountHint.maskedEmail && (
                            <p className="flex items-center gap-1.5">
                              <Mail className="w-3.5 h-3.5 shrink-0 text-emerald-800" />
                              <span>
                                ইমেইল হিন্ট:{' '}
                                <strong className="font-mono-num">{accountHint.maskedEmail}</strong>
                              </span>
                            </p>
                          )}
                          {accountHint.maskedPhone ? (
                            <p className="flex items-center gap-1.5">
                              <Phone className="w-3.5 h-3.5 shrink-0 text-emerald-800" />
                              <span>
                                মোবাইল হিন্ট:{' '}
                                <strong className="font-mono-num">{accountHint.maskedPhone}</strong>
                              </span>
                            </p>
                          ) : (
                            <p className="text-amber-800">
                              মোবাইল নম্বর এখনো সংরক্ষিত নেই — পূর্ণ ইমেইল ব্যবহার করুন।
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <form onSubmit={handleForgotPasswordSubmit} className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          মোবাইল নম্বর অথবা পূর্ণ ইমেইল ঠিকানা *
                        </label>
                        <input
                          type="text"
                          required
                          autoComplete="username"
                          value={resetIdentifier}
                          onChange={(e) => setResetIdentifier(e.target.value)}
                          placeholder="017XXXXXXXX অথবা name@gmail.com"
                          className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                        />
                      </div>

                      {resetSentMsg && (
                        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-start gap-2 leading-relaxed">
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{resetSentMsg}</span>
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowForgotPassword(false);
                            setLocalError(null);
                            setResetSentMsg(null);
                          }}
                          className="vs-glossy-option min-h-[44px] px-4 rounded-xl text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>লগইনে ফিরুন</span>
                        </button>
                        <button
                          type="submit"
                          disabled={sendingReset}
                          className="vs-glossy-option-active flex-1 min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <KeyRound className="w-4 h-4" />
                          <span>
                            {sendingReset ? 'যাচাই ও পাঠানো হচ্ছে...' : 'সাবমিট ও রিসেট লিংক পাঠান'}
                          </span>
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {!oobResetCode && !showForgotPassword && (
                  <div className="ids-panel-anim space-y-3.5">
                    {resetSuccessMsg && (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{resetSuccessMsg}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => handleGoogleLogin()}
                      disabled={signingIn}
                      className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 active:scale-[0.99] transition shadow-sm text-sm font-bold text-slate-900 flex items-center justify-center gap-3 disabled:opacity-60"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        className="w-5 h-5 shrink-0"
                        aria-hidden="true"
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                      </svg>
                      <span>
                        {signingIn
                          ? tr('Gmail খোলা হচ্ছে...', 'Opening Gmail...')
                          : tr('Gmail সিলেক্ট করে লগইন করুন', 'Continue with Gmail')}
                      </span>
                    </button>

                    <div className="relative flex items-center gap-3 py-0.5">
                      <div className="h-px flex-1 bg-slate-200/90" />
                      <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                        {tr('অথবা ইউজারনেম / পাসওয়ার্ড দিয়ে', 'or with username / password')}
                      </span>
                      <div className="h-px flex-1 bg-slate-200/90" />
                    </div>

                    <form onSubmit={handleEmailLoginSubmit} className="space-y-3.5">

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {tr('ইউজারনেম অথবা ইমেইল *', 'Username or Email *')}
                      </label>
                      <div className="relative">
                        <AtSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          required
                          autoComplete="username"
                          value={loginIdentifier}
                          onChange={(e) => setLoginIdentifier(e.target.value)}
                          placeholder={tr('mehedy অথবা name@gmail.com', 'mehedy or name@gmail.com')}
                          className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-xs font-semibold text-slate-700">
                          {tr('পাসওয়ার্ড *', 'Password *')}
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const seed = loginIdentifier.trim();
                            setShowForgotPassword(true);
                            setHintLookupInput(seed);
                            setResetIdentifier(seed.includes('@') || isLikelyPhone(seed) ? seed : '');
                            setAccountHint(null);
                            setHintChecked(false);
                            setLocalError(null);
                            setResetSentMsg(null);
                            if (seed) {
                              handleLookupHints(seed);
                            }
                          }}
                          className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 hover:underline whitespace-nowrap"
                        >
                          {tr('পাসওয়ার্ড ভুলে গেছেন?', 'Forgot password?')}
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showLoginPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder={tr('আপনার পাসওয়ার্ড দিন', 'Enter your password')}
                          className="w-full min-h-[46px] pl-10 pr-11 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((prev) => !prev)}
                          aria-label={
                            showLoginPassword
                              ? tr('পাসওয়ার্ড লুকান', 'Hide password')
                              : tr('পাসওয়ার্ড দেখুন', 'Show password')
                          }
                          className="vs-glossy-option absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900"
                        >
                          {showLoginPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={signingIn}
                      className="vs-glossy-option-active w-full min-h-[48px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>
                        {signingIn ? tr('লগইন হচ্ছে...', 'Signing in...') : tr('লগইন করুন', 'Login')}
                      </span>
                    </button>
                    </form>
                  </div>
                )}
              </div>
            ) : (
              <div className="ids-panel-anim space-y-3">
                <button
                  type="button"
                  onClick={() => handleGoogleLogin()}
                  disabled={signingIn}
                  className="w-full min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 active:scale-[0.99] transition shadow-sm text-sm font-bold text-slate-900 flex items-center justify-center gap-3 disabled:opacity-60"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="w-5 h-5 shrink-0"
                    aria-hidden="true"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  <span>
                    {signingIn
                      ? tr('Gmail খোলা হচ্ছে...', 'Opening Gmail...')
                      : tr('Gmail সিলেক্ট করে দ্রুত রেজিস্ট্রেশন', 'Quick Register with Gmail')}
                  </span>
                </button>

                <div className="relative flex items-center gap-3 py-0.5">
                  <div className="h-px flex-1 bg-slate-200/90" />
                  <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                    {tr('অথবা ফর্ম পূরণ করুন', 'or fill the form')}
                  </span>
                  <div className="h-px flex-1 bg-slate-200/90" />
                </div>
                <form onSubmit={handleRegisterSubmit} className="space-y-3">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    তথ্য পূরণ করে রেজিস্ট্রেশন করুন। Super Admin অনুমোদন (Approval) ও রোল নির্ধারণ করার পর প্রবেশ করতে পারবেন।
                  </p>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name (English) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="e.g. Md. Nayem Hasan"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Username (লগইনের জন্য) *
                    </label>
                    <div className="relative">
                      <AtSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={32}
                        autoComplete="username"
                        value={regUsername}
                        onChange={(e) => setRegUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                        placeholder="e.g. nayem_hasan"
                        className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm font-mono-num text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      />
                    </div>
                  </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email *
                    </label>
                    <input
                      type="email"
                      required
                      maxLength={140}
                      autoComplete="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="name@gmail.com"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mobile *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={32}
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm font-mono-num text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Father Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={regFatherName}
                    onChange={(e) => setRegFatherName(e.target.value)}
                    placeholder="পিতার নাম লিখুন"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Present Address *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={240}
                    value={regPresentAddress}
                    onChange={(e) => setRegPresentAddress(e.target.value)}
                    placeholder="বর্তমান ঠিকানা লিখুন"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Password *
                    </label>
                    <div className="relative">
                      <input
                        type={showRegPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="কমপক্ষে ৬ অক্ষর"
                        className="w-full min-h-[44px] pl-3.5 pr-10 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((prev) => !prev)}
                        aria-label={showRegPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                        className="vs-glossy-option absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900"
                      >
                        {showRegPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Confirm Password *
                    </label>
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="পুনরায় পাসওয়ার্ড"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    বিদ্যমান সদস্য নাম নির্বাচন করুন (আগে থেকেই ১৩ জনে থাকলে)
                  </label>
                  <select
                    value={regMemberId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setRegMemberId(id);
                      const found = SEEDED_MEMBER_OPTIONS.find((m) => m.recordId === id);
                      if (found && !regName.trim()) {
                        setRegName(found.name);
                      }
                    }}
                    className="vs-glossy-select w-full min-h-[44px] px-3.5 rounded-xl text-sm text-slate-900"
                  >
                    <option value="">-- বিদ্যমান সদস্য বাছাই করুন / নতুন আবেদন --</option>
                    {SEEDED_MEMBER_OPTIONS.map((m) => (
                      <option key={m.recordId} value={m.recordId}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={signingIn}
                  className="vs-glossy-option-active w-full min-h-[46px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{signingIn ? 'রেজিস্ট্রেশন হচ্ছে...' : 'রেজিস্ট্রেশন করুন (Register)'}</span>
                </button>
              </form>
              </div>
            )}

            {(localError || errorMsg) && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 space-y-2.5">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{localError || errorMsg}</span>
                </div>
                {portalMode === 'login' &&
                  !showForgotPassword &&
                  !oobResetCode &&
                  /সঠিক নয়|নিবন্ধিত নয়|পাসওয়ার্ড/.test(localError || errorMsg || '') && (
                    <div className="flex flex-wrap gap-2 pl-6">
                      <button
                        type="button"
                        onClick={() => {
                          const seed = loginIdentifier.trim();
                          if (seed.includes('@')) {
                            setRegEmail(seed.toLowerCase());
                          } else if (seed) {
                            setRegUsername(seed.toLowerCase().replace(/\s+/g, ''));
                          }
                          setPortalMode('register');
                          setLocalError(null);
                        }}
                        className="vs-glossy-option min-h-[34px] px-3 rounded-lg text-[11px] font-bold text-emerald-900 inline-flex items-center gap-1"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>এই তথ্য দিয়ে রেজিস্ট্রেশন করুন</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const seed = loginIdentifier.trim();
                          setShowForgotPassword(true);
                          setHintLookupInput(seed);
                          setResetIdentifier(
                            seed.includes('@') || isLikelyPhone(seed) ? seed : ''
                          );
                          setAccountHint(null);
                          setHintChecked(false);
                          setLocalError(null);
                          setResetSentMsg(null);
                          if (seed) {
                            handleLookupHints(seed);
                          }
                        }}
                        className="vs-glossy-option min-h-[34px] px-3 rounded-lg text-[11px] font-bold text-slate-800 inline-flex items-center gap-1"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>নতুন পাসওয়ার্ড সেট করুন</span>
                      </button>
                    </div>
                  )}
              </div>
            )}

            <div className="space-y-2 rounded-xl bg-white/70 border border-slate-200/80 p-3 text-[11px] text-slate-600 leading-relaxed">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
                <span>
                  {tr(
                    'নিরাপত্তা নিশ্চয়তা: নতুন অ্যাকাউন্ট Super Admin দ্বারা অনুমোদিত ও রোল নির্ধারিত না হওয়া পর্যন্ত কোনো আর্থিক তথ্য দেখতে বা পরিবর্তন করতে পারবে না।',
                    'Security: New accounts cannot view or modify financial data until approved and assigned a role by Super Admin.'
                  )}
                </span>
              </div>
              <p className="pl-6 text-slate-500">
                {tr(
                  'সহজে লগইনের জন্য উপরের “Gmail সিলেক্ট করে লগইন করুন” বাটন ব্যবহার করুন, অথবা ইউজারনেম ও পাসওয়ার্ড দিয়ে প্রবেশ করুন।',
                  'Use “Continue with Gmail” above for easy passwordless login, or sign in with username and password.'
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Super Admin email accounts created via Email/Password must verify email once before Super Owner Firestore access activates
  if (isSuperOwnerEmail(user.email) && !user.emailVerified) {
    const handleCheckVerified = async () => {
      setLocalError(null);
      setVerifyNotice(null);
      setVerifyingEmailAction(true);
      try {
        const verified = await onReloadAuthUser();
        if (!verified) {
          setLocalError('ইমেইল এখনো ভেরিফাই হয়নি। আপনার ইনবক্সের লিংকে ক্লিক করে আবার চেক করুন।');
        }
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'ভেরিফিকেশন যাচাই করতে সমস্যা হয়েছে।');
      } finally {
        setVerifyingEmailAction(false);
      }
    };

    const handleResendVerify = async () => {
      setLocalError(null);
      setVerifyNotice(null);
      setVerifyingEmailAction(true);
      try {
        await onResendVerificationEmail();
        setVerifyNotice(`আপনার ইমেইলে (${user.email}) ভেরিফিকেশন লিংক পাঠানো হয়েছে। ইনবক্স বা Spam ফোল্ডার চেক করুন।`);
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'ইমেইল পাঠাতে সমস্যা হয়েছে।');
      } finally {
        setVerifyingEmailAction(false);
      }
    };

    return (
      <div className="min-h-dvh vs-canvas flex items-center justify-center p-4 sm:p-6">
        <div className="vs-glossy-card w-full max-w-md rounded-3xl overflow-hidden">
          <div className="h-1.5 w-full bg-gradient-to-r from-sky-600 via-emerald-700 to-amber-500" />
          <div className="p-6 sm:p-8 space-y-5 text-center">
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center justify-center mx-auto">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-slate-950">
                Super Admin ইমেইল ভেরিফিকেশন
              </h2>
              <p className="text-xs text-slate-500">{user.email}</p>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed pt-1">
                Super Admin অ্যাক্সেস সক্রিয় করতে আপনার ইমেইলে পাঠানো ভেরিফিকেশন লিংকে ক্লিক করে নিচের বাটনে চাপ দিন।
              </p>
            </div>

            {verifyNotice && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-start gap-2 text-left">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{verifyNotice}</span>
              </div>
            )}

            {localError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex items-start gap-2 text-left">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{localError}</span>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleCheckVerified}
                disabled={verifyingEmailAction}
                className="vs-glossy-option-active w-full min-h-[46px] rounded-xl text-sm font-bold disabled:opacity-50"
              >
                {verifyingEmailAction ? 'যাচাই হচ্ছে...' : 'ভেরিফিকেশন সম্পন্ন হয়েছে — প্রবেশ করুন'}
              </button>
              <button
                type="button"
                onClick={handleResendVerify}
                disabled={verifyingEmailAction}
                className="vs-glossy-option w-full min-h-[44px] rounded-xl text-xs font-semibold text-slate-800 disabled:opacity-50"
              >
                ভেরিফিকেশন ইমেইল আবার পাঠান
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="vs-glossy-option w-full min-h-[42px] rounded-xl text-xs font-semibold text-slate-600 inline-flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span>লগইন পেজে ফিরে যান</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Society bootstrap pending
  if (societyNotReady) {
    return (
      <div className="min-h-dvh vs-canvas flex items-center justify-center p-4 sm:p-6">
        <div className="vs-glossy-card w-full max-w-md rounded-3xl overflow-hidden">
          <div className="h-1.5 w-full bg-gradient-to-r from-sky-600 via-emerald-700 to-amber-500" />
          <div className="p-6 sm:p-8 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center mx-auto">
              <Clock className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">পোর্টাল এখনো চালু হয়নি</h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              সুপার অ্যাডমিন প্রথমবার লগইন করে সিস্টেম সক্রিয় করার পর আপনার রেজিস্ট্রেশন অনুমোদন সম্পন্ন হবে।
            </p>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-center space-y-1">
              <p className="text-sm font-bold text-amber-950">
                Contact with Mehedy 01761395133 for approval to login
              </p>
            </div>
            <p className="text-xs text-slate-500">{user.email}</p>
            <button
              type="button"
              onClick={onSignOut}
              className="vs-glossy-option min-h-[44px] px-5 rounded-xl text-xs font-semibold text-slate-800 inline-flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>অন্য অ্যাকাউন্ট দিয়ে চেষ্টা করুন</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Loading societyUser profile
  if (!societyUser) {
    return (
      <div className="min-h-dvh vs-canvas flex items-center justify-center p-6">
        <div className="vs-glossy-card w-full max-w-sm rounded-3xl px-7 py-7 text-center space-y-3.5">
          <div className="ids-logo-anim ids-logo-sheen w-20 h-20 rounded-3xl bg-white border border-slate-200/80 p-1.5 mx-auto shadow-md flex items-center justify-center">
            <img
              src="/assets/aistudio/IMG-20261209-WA0001_ce3c8589.jpg"
              alt="IDS Logo"
              loading="eager"
              fetchPriority="high"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain rounded-2xl"
            />
          </div>
          <p className="ids-text-anim-1 text-xl font-display font-black tracking-tight text-slate-950">IDS · আইডিএস</p>
          <p className="ids-text-anim-2 text-xs text-slate-500">
            {user.email ? `${user.email} — ` : ''}আপনার রোল ও ভেরিফিকেশন যাচাই হচ্ছে...
          </p>

          {profileLoadError && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 leading-relaxed text-left">
              {profileLoadError}
            </div>
          )}

          <div className="pt-1 flex flex-col gap-2">
            {profileLoadError && onRetryProfile && (
              <button
                type="button"
                onClick={onRetryProfile}
                className="vs-glossy-option-active w-full min-h-[42px] px-4 rounded-xl text-xs font-bold"
              >
                আবার চেষ্টা করুন
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="vs-glossy-option w-full min-h-[42px] px-4 rounded-xl text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>লগআউট / লগইন পেজে যান</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 2A: Pending Verification Screen for Registered Members
  if (societyUser.accountStatus === 'pending') {
    const requestedMember = SEEDED_MEMBER_OPTIONS.find(
      (m) => m.recordId === (reqMemberId || societyUser.requestedMemberId)
    );

    const handleSavePendingInfo = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!reqName.trim() || !ENGLISH_NAME_PATTERN.test(reqName.trim())) {
        setReqSavedMsg(null);
        setLocalError('অনুগ্রহ করে Full Name ইংরেজিতে (English letters) লিখুন।');
        return;
      }
      setLocalError(null);
      setSavingReq(true);
      setReqSavedMsg(null);
      try {
        await onUpdatePendingInfo({
          username: reqUsername.trim() ? normalizeUsername(reqUsername) : undefined,
          displayName: reqName.trim(),
          phone: reqPhone.trim(),
          fatherName: reqFatherName.trim(),
          presentAddress: reqPresentAddress.trim(),
          requestedMemberId: reqMemberId,
        });
        setReqSavedMsg('আপনার রেজিস্ট্রেশন তথ্য আপডেট হয়েছে। সুপার অ্যাডমিন অনুমোদন করলে লগইন করতে পারবেন।');
      } finally {
        setSavingReq(false);
      }
    };

    return (
      <div className="min-h-dvh vs-canvas flex items-center justify-center p-4 sm:p-6">
        <div className="vs-glossy-card w-full max-w-md rounded-3xl overflow-hidden">
          <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-emerald-700 to-sky-600" />
          <div className="p-6 sm:p-8 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0">
                  <Clock className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900">অনুমোদনের অপেক্ষায় (Pending)</h2>
                  <p className="text-xs text-slate-500 truncate">{user.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="vs-glossy-option min-h-[40px] px-3 rounded-xl text-xs font-semibold text-slate-700 flex items-center gap-1.5 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>লগআউট</span>
              </button>
            </div>

            {/* Required prominent approval contact notice */}
            <div className="rounded-2xl bg-gradient-to-br from-emerald-950 to-emerald-900 text-white p-4 shadow-md space-y-2">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>রেজিস্ট্রেশন অনুরোধ জমা হয়েছে (Pending Approval)</span>
              </div>
              <p className="text-base font-bold tracking-tight text-white leading-snug">
                Contact with Mehedy 01761395133 for approval to login
              </p>
              <a
                href="tel:01761395133"
                className="vs-glossy-option-active inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>কল করুন: 01761395133</span>
              </a>
            </div>

            <div className="rounded-xl bg-amber-50/90 border border-amber-200 p-3.5 text-xs text-amber-950 leading-relaxed space-y-1">
              <p>
                Super Admin <strong>Mehedy Hasan Suzon</strong> আপনার তথ্য যাচাই করে অনুমোদন (Approval) ও রোল নির্ধারণ করে দিলে আপনি লগইন করতে পারবেন।
              </p>
              {requestedMember && (
                <p className="font-semibold text-emerald-950">
                  অনুরোধকৃত বিদ্যমান সদস্য নাম: {requestedMember.name}
                </p>
              )}
            </div>

            <form onSubmit={handleSavePendingInfo} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name (English) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={reqName}
                  onChange={(e) => setReqName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mobile *
                </label>
                <input
                  type="tel"
                  required
                  maxLength={32}
                  value={reqPhone}
                  onChange={(e) => setReqPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-mono-num text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Father Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={reqFatherName}
                  onChange={(e) => setReqFatherName(e.target.value)}
                  placeholder="পিতার নাম"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Present Address *
                </label>
                <input
                  type="text"
                  required
                  maxLength={240}
                  value={reqPresentAddress}
                  onChange={(e) => setReqPresentAddress(e.target.value)}
                  placeholder="বর্তমান ঠিকানা"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  বিদ্যমান সদস্য নাম (যদি আগে থেকেই তালিকায় থাকেন)
                </label>
                <select
                  value={reqMemberId}
                  onChange={(e) => setReqMemberId(e.target.value)}
                  className="vs-glossy-select w-full min-h-[44px] px-3.5 rounded-xl text-sm text-slate-900"
                >
                  <option value="">-- বিদ্যমান সদস্য নির্বাচন করুন --</option>
                  {SEEDED_MEMBER_OPTIONS.map((m) => (
                    <option key={m.recordId} value={m.recordId}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              {localError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{localError}</span>
                </div>
              )}

              {reqSavedMsg && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{reqSavedMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={savingReq}
                className="vs-glossy-option-active w-full min-h-[44px] rounded-xl text-xs font-bold disabled:opacity-50"
              >
                {savingReq ? 'আপডেট হচ্ছে...' : 'রেজিস্ট্রেশন তথ্য আপডেট করুন'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // Step 2B: Suspended Screen
  if (societyUser.accountStatus === 'suspended') {
    return (
      <div className="min-h-dvh vs-canvas flex items-center justify-center p-4 sm:p-6">
        <div className="vs-glossy-card w-full max-w-md rounded-3xl overflow-hidden">
          <div className="h-1.5 w-full bg-rose-700" />
          <div className="p-6 sm:p-8 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center mx-auto">
              <Ban className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">অ্যাকাউন্ট স্থগিত করা হয়েছে</h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              আপনার IDS পোর্টাল অ্যাক্সেস বর্তমানে স্থগিত আছে। পুনরায় চালু করতে সুপার অ্যাডমিনের সাথে যোগাযোগ করুন (Mehedy · 01761395133)।
            </p>
            <p className="text-xs text-slate-500">{user.email}</p>
            <button
              type="button"
              onClick={onSignOut}
              className="vs-glossy-option min-h-[44px] px-5 rounded-xl text-xs font-semibold text-slate-800 inline-flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>লগআউট করুন</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isGoogleSignedIn = user.providerData?.some((p) => p.providerId === 'google.com');

  // Google Accounts sign-in and non-owner active users do not need extra PIN/password
  if (societyUser.role !== 'owner' || isGoogleSignedIn) {
    return null;
  }

  // Wait for settings doc load for Super Admin PIN check
  if (!settings) {
    return (
      <div className="min-h-dvh vs-canvas flex items-center justify-center p-6">
        <div className="vs-glossy-card rounded-3xl px-8 py-7 text-center space-y-3">
          <div className="ids-logo-anim ids-logo-sheen w-20 h-20 rounded-3xl bg-white border border-slate-200/80 p-1.5 mx-auto shadow-md flex items-center justify-center">
            <img
              src="/assets/aistudio/IMG-20261209-WA0001_ce3c8589.jpg"
              alt="IDS Logo"
              loading="eager"
              fetchPriority="high"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain rounded-2xl"
            />
          </div>
          <p className="ids-text-anim-1 text-xl font-display font-black tracking-tight text-slate-950">IDS</p>
          <p className="ids-text-anim-2 text-xs text-slate-500">সুপার অ্যাডমিনের নিরাপত্তা সেটিংস প্রস্তুত হচ্ছে...</p>
        </div>
      </div>
    );
  }

  const isLockedOut = settings.lockedUntilMs > nowMs;
  const remainingMinutes = Math.max(1, Math.ceil((settings.lockedUntilMs - nowMs) / 60000));
  const needsPinSetup = !settings.pinHash;

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (isLockedOut) {
      setLocalError(
        `বারবার ভুল PIN দেওয়ার কারণে অ্যাকাউন্ট ${toBanglaDigits(remainingMinutes)} মিনিটের জন্য লক আছে।`
      );
      return;
    }

    if (Number(mathInput.trim()) !== mathChallenge.answer) {
      setLocalError('অঙ্কের উত্তরটি সঠিক নয়। আবার চেষ্টা করুন।');
      setMathChallenge(createMathChallenge());
      setMathInput('');
      return;
    }

    if (pin.trim().length < 4) {
      setLocalError('অন্তত ৪ সংখ্যার PIN দিন।');
      return;
    }

    setSubmitting(true);
    try {
      if (needsPinSetup) {
        if (pin.trim() !== confirmPin.trim()) {
          setLocalError('দুটি PIN মেলেনি।');
          return;
        }
        const hashed = await hashPin(pin, user.uid);
        await onPinSetup(hashed);
        if (rememberDevice) {
          window.localStorage.setItem(`ids_saved_pin_${user.uid}`, pin.trim());
        }
        onPinVerified();
      } else {
        const hashed = await hashPin(pin, user.uid);
        if (hashed === settings.pinHash) {
          if (rememberDevice) {
            window.localStorage.setItem(`ids_saved_pin_${user.uid}`, pin.trim());
          } else {
            window.localStorage.removeItem(`ids_saved_pin_${user.uid}`);
          }
          await onPinResetAttempts();
          onPinVerified();
        } else {
          const nextAttempts = (settings.failedPinAttempts || 0) + 1;
          const lockUntil = nextAttempts >= MAX_PIN_ATTEMPTS ? Date.now() + LOCK_DURATION_MS : 0;
          await onPinFailedAttempt(nextAttempts, lockUntil);
          setMathChallenge(createMathChallenge());
          setMathInput('');
          if (lockUntil > 0) {
            setLocalError('৫ বার ভুল PIN দেওয়ায় নিরাপত্তা লক (১৫ মিনিট) চালু হয়েছে।');
          } else {
            setLocalError(
              `PIN সঠিক নয়। আর ${toBanglaDigits(MAX_PIN_ATTEMPTS - nextAttempts)} বার চেষ্টা করতে পারবেন।`
            );
          }
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (pinUnlocked) return null;

  return (
    <div className="min-h-dvh vs-canvas flex items-center justify-center p-4 sm:p-6">
      <div className="vs-glossy-card w-full max-w-md rounded-3xl overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-sky-600 via-emerald-700 to-amber-500" />

        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="ids-logo-anim ids-logo-sheen w-14 h-14 rounded-2xl bg-white border border-slate-200/90 p-1 shadow-sm shrink-0 flex items-center justify-center">
                <img
                  src="/assets/aistudio/IMG-20261209-WA0001_ce3c8589.jpg"
                  alt="IDS Logo"
                  loading="eager"
                  fetchPriority="high"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain rounded-xl"
                />
              </div>
              <div className="min-w-0">
                <div className="ids-text-anim-1 flex items-center gap-1.5">
                  <span className="text-lg font-display font-black tracking-tight text-slate-950">
                    IDS · আইডিএস
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-xs font-semibold text-emerald-900 inline-flex items-center gap-1">
                    {needsPinSetup ? (
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{needsPinSetup ? 'PIN সেটআপ' : 'সুপার অ্যাডমিন আনলক'}</span>
                  </span>
                </div>
                <p className="text-xs text-slate-500 truncate mt-0.5">{user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="vs-glossy-option min-h-[42px] px-3 rounded-xl text-xs font-medium text-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              <span>বের হন</span>
            </button>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {needsPinSetup ? 'নতুন সুপার অ্যাডমিন PIN (৪–৮ সংখ্যা)' : 'আপনার সুপার অ্যাডমিন PIN দিন'}
              </label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••"
                maxLength={12}
                className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-mono-num text-lg tracking-widest focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>

            {needsPinSetup && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  PIN পুনরায় লিখুন
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  placeholder="••••"
                  maxLength={12}
                  className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-mono-num text-lg tracking-widest focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                মানুষ যাচাই (অঙ্ক):{' '}
                <span className="font-bold text-emerald-900">{mathChallenge.question}</span>
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={mathInput}
                onChange={(e) => setMathInput(e.target.value)}
                placeholder="উত্তর লিখুন"
                className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-mono-num text-base focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
                className="mt-1 w-4 h-4 rounded border-slate-300 text-emerald-900 focus:ring-emerald-700"
              />
              <span className="text-xs text-slate-600 leading-relaxed">
                এই ডিভাইসে PIN মনে রাখুন (Remember PIN)
              </span>
            </label>

            {rememberDevice && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 leading-relaxed">
                সতর্কতা: অন্য কারো ফোন বা শেয়ার করা ডিভাইসে কখনো &ldquo;Remember PIN&rdquo; টিক দেবেন না।
              </p>
            )}

            {isLockedOut && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                নিরাপত্তা লক সক্রিয়: অনুগ্রহ করে {toBanglaDigits(remainingMinutes)} মিনিট পর আবার চেষ্টা করুন।
              </div>
            )}

            {localError && !isLockedOut && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{localError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || isLockedOut}
              className="vs-glossy-option-active w-full min-h-[48px] rounded-xl font-semibold text-sm disabled:opacity-50"
            >
              {submitting
                ? 'যাচাই হচ্ছে...'
                : needsPinSetup
                  ? 'PIN সেট করুন ও প্রবেশ করুন'
                  : 'প্রবেশ করুন'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
