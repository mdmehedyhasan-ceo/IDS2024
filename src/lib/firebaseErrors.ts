export function isTransientFirestoreUnavailableError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code).toLowerCase()
      : '';

  if (code === 'unavailable' || code === 'firestore/unavailable') {
    return true;
  }

  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message)
        : String(error ?? '');

  const normalized = message.toLowerCase();
  return (
    normalized.includes('the client is offline') ||
    normalized.includes('could not reach cloud firestore backend') ||
    normalized.includes('code=unavailable') ||
    normalized.includes('failed to get document because the client is offline') ||
    normalized.includes('network-request-failed')
  );
}

export function mapAuthErrorToMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  if (code === 'auth/network-request-failed') {
    return 'সার্ভারে সংযোগ করা যায়নি (নেটওয়ার্ক ত্রুটি)। অনুগ্রহ করে ইন্টারনেট সংযোগ পরীক্ষা করুন, VPN বা অ্যাড-ব্লকার বন্ধ করে আবার চেষ্টা করুন।';
  }
  if (code === 'auth/popup-blocked') {
    return 'ব্রাউজার অনুমোদন পপ-আপ ব্লক করেছে। অনুগ্রহ করে এই সাইটের জন্য Pop-up চালু করে আবার চেষ্টা করুন।';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google অনুমোদন পপ-আপটি সম্পূর্ণ হওয়ার আগেই বন্ধ করা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
  }
  if (code === 'auth/unauthorized-domain') {
    const currentHost =
      typeof window !== 'undefined' && window.location.hostname
        ? window.location.hostname
        : 'এই ডোমেইন';
    return `ডোমেইনটি (${currentHost}) Firebase Auth-এ অনুমোদিত নয়। Firebase Console → Authentication → Settings → Authorized domains-এ "${currentHost}" যোগ করে আবার চেষ্টা করুন।`;
  }
  if (code === 'auth/email-already-in-use') {
    return 'এই ইমেইল দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট রেজিস্ট্রেশন করা আছে। অনুগ্রহ করে লগইন করুন।';
  }
  if (code === 'auth/invalid-email') {
    return 'সঠিক ইমেইল ঠিকানা লিখুন।';
  }
  if (code === 'auth/weak-password') {
    return 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'ইউজারনেম/ইমেইল অথবা পাসওয়ার্ড সঠিক নয়। যদি এখনো পাসওয়ার্ড তৈরি না করে থাকেন, তবে “নতুন রেজিস্ট্রেশন” ট্যাবে অ্যাকাউন্ট তৈরি করুন; অথবা আগে Google দিয়ে লগইন করে থাকলে “পাসওয়ার্ড ভুলে গেছেন?” থেকে নতুন পাসওয়ার্ড সেট করুন।';
  }
  if (code === 'auth/missing-password') {
    return 'অনুগ্রহ করে পাসওয়ার্ড লিখুন।';
  }
  if (code === 'auth/user-disabled') {
    return 'এই অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে। অনুগ্রহ করে সুপার অ্যাডমিনের সাথে যোগাযোগ করুন।';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Firebase Console → Authentication → Sign-in method থেকে Google এবং Email/Password লগইন চালু (Enable) করুন।';
  }
  if (code === 'auth/too-many-requests') {
    return 'অতিরিক্ত চেষ্টার কারণে সাময়িকভাবে অনুরোধ সীমিত করা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।';
  }
  if (code === 'auth/expired-action-code' || code === 'auth/invalid-action-code') {
    return 'পাসওয়ার্ড রিসেট লিংকটি মেয়াদোত্তীর্ণ বা সঠিক নয়। অনুগ্রহ করে আবার নতুন রিসেট লিংক পাঠান।';
  }
  if (code === 'auth/requires-recent-login') {
    return 'নিরাপত্তার স্বার্থে অনুগ্রহ করে পুনরায় লগইন করে আবার চেষ্টা করুন।';
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'লগইন ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
}
