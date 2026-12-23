import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  AlertCircle,
  Shield,
  Trash2,
  UserCircle,
  Phone,
  Mail,
  MapPin,
  Droplets,
  Briefcase,
  CalendarClock,
} from 'lucide-react';
import { toBanglaDigits } from '../data/banks';
import { compressProfileImage } from '../lib/imageUtils';
import type { OwnerProfile } from '../types/ids';
import { ConfirmModal } from './ConfirmModal';

interface PersonalProfileViewProps {
  defaultDisplayName: string;
  defaultDesignation?: string;
  userEmail: string;
  userPhotoFallback: string;
  profile: OwnerProfile | null;
  lateMonthsCount?: number;
  onSaveProfile: (input: {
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
  }) => Promise<void>;
}

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const PersonalProfileView: React.FC<PersonalProfileViewProps> = ({
  defaultDisplayName,
  defaultDesignation = 'সদস্য (IDS)',
  userEmail,
  userPhotoFallback,
  profile,
  lateMonthsCount,
  onSaveProfile,
}) => {
  const [fullName, setFullName] = useState(profile?.fullName || defaultDisplayName || '');
  const [designation, setDesignation] = useState(profile?.designation || defaultDesignation);
  const [email, setEmail] = useState(profile?.email || userEmail || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [nid, setNid] = useState(profile?.nid || '');
  const [bloodGroup, setBloodGroup] = useState(profile?.bloodGroup || '');
  const [dateOfBirth, setDateOfBirth] = useState(profile?.dateOfBirth || '');
  const [address, setAddress] = useState(profile?.address || '');
  const [photoUrl, setPhotoUrl] = useState(profile?.photoUrl || userPhotoFallback || '');
  const [bio, setBio] = useState(profile?.bio || '');

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [confirmRemovePhoto, setConfirmRemovePhoto] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || defaultDisplayName || '');
      setDesignation(profile.designation || defaultDesignation);
      setEmail(profile.email || userEmail || '');
      setPhone(profile.phone || '');
      setNid(profile.nid || '');
      setBloodGroup(profile.bloodGroup || '');
      setDateOfBirth(profile.dateOfBirth || '');
      setAddress(profile.address || '');
      setPhotoUrl(profile.photoUrl || '');
      setBio(profile.bio || '');
    }
  }, [profile, defaultDisplayName, defaultDesignation, userEmail]);

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setUploadingPhoto(true);
    try {
      const compressed = await compressProfileImage(file);
      setPhotoUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ছবি আপলোড করতে সমস্যা হয়েছে।');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!fullName.trim()) {
      setErrorMsg('আপনার পূর্ণ নাম লিখুন।');
      return;
    }

    setSaving(true);
    try {
      await onSaveProfile({
        fullName: fullName.trim().slice(0, 120),
        designation: designation.trim().slice(0, 100),
        email: email.trim().slice(0, 140),
        phone: phone.trim().slice(0, 32),
        nid: nid.trim().slice(0, 40),
        bloodGroup: bloodGroup.trim().slice(0, 12),
        dateOfBirth: dateOfBirth.trim().slice(0, 20),
        address: address.trim().slice(0, 240),
        photoUrl: photoUrl.trim().slice(0, 60000),
        bio: bio.trim().slice(0, 500),
      });
      setSuccessMsg('আপনার ব্যক্তিগত প্রোফাইল ও ছবি সফলভাবে সংরক্ষণ করা হয়েছে।');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'প্রোফাইল সেভ করতে সমস্যা হয়েছে।');
    } finally {
      setSaving(false);
    }
  };

  const initials = (fullName || defaultDisplayName || 'IDS')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Profile Preview Card */}
      <section className="lg:col-span-4 vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="relative">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={fullName || 'Owner Profile Picture'}
                referrerPolicy="no-referrer"
                className="w-28 h-28 rounded-3xl object-cover border-2 border-white shadow-md bg-white"
              />
            ) : (
              <div className="vs-glossy-option-active w-28 h-28 rounded-3xl flex items-center justify-center text-2xl font-display font-extrabold">
                {initials || <UserCircle className="w-12 h-12" />}
              </div>
            )}
          </div>

          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900">
              {fullName || defaultDisplayName}
            </h1>
            {designation && (
              <p className="text-xs font-semibold text-emerald-900 flex items-center justify-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 shrink-0" />
                <span>{designation}</span>
              </p>
            )}
          </div>
        </div>

        {/* Upload / Remove Photo Options */}
        <div className="space-y-2 pt-2 border-t border-slate-200/70">
          <label className="vs-glossy-option-active w-full min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer">
            <Camera className="w-4 h-4 shrink-0" />
            <span>{uploadingPhoto ? 'ছবি প্রস্তুত হচ্ছে...' : 'গ্যালারি থেকে ছবি আপলোড'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={handlePhotoPick}
              disabled={uploadingPhoto}
              className="hidden"
            />
          </label>

          {photoUrl && (
            <button
              type="button"
              onClick={() => setConfirmRemovePhoto(true)}
              className="vs-glossy-option w-full min-h-[42px] px-4 rounded-xl text-xs font-semibold text-rose-700 flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>প্রোফাইল ছবি সরান</span>
            </button>
          )}
        </div>

        {/* Quick Info Summary */}
        <div className="space-y-2.5 pt-2 border-t border-slate-200/70 text-xs text-slate-600">
          {phone && (
            <div className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
              <span className="font-mono-num font-medium text-slate-900">{phone}</span>
            </div>
          )}
          {email && (
            <div className="flex items-center gap-2 min-w-0">
              <Mail className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
              <span className="truncate text-slate-800">{email}</span>
            </div>
          )}
          {bloodGroup && (
            <div className="flex items-center gap-2">
              <Droplets className="w-3.5 h-3.5 text-rose-700 shrink-0" />
              <span className="font-semibold text-slate-900">রক্তের গ্রুপ: {bloodGroup}</span>
            </div>
          )}
          {address && (
            <div className="flex items-start gap-2">
              <MapPin className="w-3.5 h-3.5 text-emerald-800 shrink-0 mt-0.5" />
              <span className="text-slate-700 leading-relaxed">{address}</span>
            </div>
          )}
        </div>

        {typeof lateMonthsCount === 'number' && (
          <div
            className={`rounded-xl border p-3 text-xs flex items-start gap-2 leading-relaxed ${
              lateMonthsCount > 0
                ? 'bg-rose-50/90 border-rose-200 text-rose-950'
                : 'bg-emerald-50/85 border-emerald-200 text-emerald-950'
            }`}
          >
            <CalendarClock
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                lateMonthsCount > 0 ? 'text-rose-700' : 'text-emerald-800'
              }`}
            />
            <div className="space-y-0.5">
              <p className="font-bold">
                {lateMonthsCount > 0
                  ? `বিলম্বিত (লেট) পেমেন্ট: ${toBanglaDigits(lateMonthsCount)} মাস`
                  : 'বিলম্বিত পেমেন্ট: নেই (সময়মতো)'}
              </p>
              <p className={lateMonthsCount > 0 ? 'text-rose-800' : 'text-emerald-800'}>
                প্রতি মাসের পেমেন্ট ১৫ তারিখের মধ্যে করার জন্য অনুরোধ করা হচ্ছে।
              </p>
            </div>
          </div>
        )}

        <div className="rounded-xl bg-emerald-50/85 border border-emerald-200 p-3 text-xs text-emerald-950 flex items-start gap-2 leading-relaxed">
          <Shield className="w-4 h-4 shrink-0 mt-0.5 text-emerald-800" />
          <span>
            এই ব্যক্তিগত তথ্য ও ছবি শুধু আপনার সুরক্ষিত ক্লাউড অ্যাকাউন্টে থাকে, Google Sheet-এ পাঠানো হয় না।
          </span>
        </div>
      </section>

      {/* Right: Edit Personal Information Form */}
      <section className="lg:col-span-8 vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">ব্যক্তিগত প্রোফাইল ও তথ্য</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            আপনার প্রোফাইল ছবি, যোগাযোগের নম্বর, NID, রক্তের গ্রুপ ও ঠিকানা যোগ বা পরিবর্তন করুন।
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                পূর্ণ নাম *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="আপনার পূর্ণ নাম"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                পদবি / ভূমিকা (IDS)
              </label>
              <input
                type="text"
                maxLength={100}
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="যেমন: Super Admin / Admin / সদস্য"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                মোবাইল নম্বর
              </label>
              <input
                type="tel"
                maxLength={32}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm font-mono-num text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                ইমেইল ঠিকানা
              </label>
              <input
                type="email"
                maxLength={140}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@gmail.com"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                জাতীয় পরিচয়পত্র (NID)
              </label>
              <input
                type="text"
                maxLength={40}
                value={nid}
                onChange={(e) => setNid(e.target.value)}
                placeholder="NID নম্বর"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm font-mono-num text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                জন্ম তারিখ
              </label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm font-mono-num text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>
          </div>

          {/* Blood Group Glossy Options */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              রক্তের গ্রুপ (Blood Group)
            </label>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {BLOOD_GROUPS.map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => setBloodGroup(bloodGroup === bg ? '' : bg)}
                  className={`min-h-[42px] rounded-xl text-xs font-bold whitespace-nowrap ${
                    bloodGroup === bg
                      ? 'vs-glossy-option-active'
                      : 'vs-glossy-option text-slate-800'
                  }`}
                >
                  {bg}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              বর্তমান / স্থায়ী ঠিকানা
            </label>
            <input
              type="text"
              maxLength={240}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="গ্রাম, পোস্ট অফিস, থানা, জেলা"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              ছবির লিংক (URL — গ্যালারি থেকে আপলোড করলে স্বয়ংক্রিয় পূরণ হবে)
            </label>
            <input
              type="text"
              maxLength={60000}
              value={photoUrl.startsWith('data:image/') ? '' : photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              placeholder={
                photoUrl.startsWith('data:image/')
                  ? 'ডিভাইস থেকে প্রোফাইল ছবি যুক্ত আছে (বদলাতে লিংক দিন বা নতুন আপলোড করুন)'
                  : 'https://...'
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              সংক্ষিপ্ত পরিচিতি / ব্যক্তিগত নোট
            </label>
            <textarea
              rows={3}
              maxLength={500}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="নিজের সম্পর্কে বা জরুরি যোগাযোগের তথ্য লিখুন..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
            />
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="vs-glossy-option-active w-full min-h-[48px] rounded-xl text-sm font-bold disabled:opacity-50"
          >
            {saving ? 'সংরক্ষণ হচ্ছে...' : 'ব্যক্তিগত প্রোফাইল সেভ করুন'}
          </button>
        </form>
      </section>

      <ConfirmModal
        open={confirmRemovePhoto}
        title="প্রোফাইল ছবি রিমোভ করবেন?"
        description="আপনি কি আপনার প্রোফাইল ছবিটি রিমোভ করতে চাচ্ছেন?"
        confirmLabel="হ্যাঁ, রিমোভ করুন"
        destructive
        onConfirm={() => {
          setPhotoUrl('');
          setConfirmRemovePhoto(false);
        }}
        onCancel={() => setConfirmRemovePhoto(false)}
      />
    </div>
  );
};
