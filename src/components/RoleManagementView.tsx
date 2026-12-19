import React, { useMemo, useState } from 'react';
import {
  UserCog,
  MailPlus,
  Trash2,
  CheckCircle2,
  Clock,
  Ban,
  ShieldCheck,
  AlertCircle,
  Link2,
  SlidersHorizontal,
  LayoutDashboard,
  PlusCircle,
  Users,
  Briefcase,
  UserCircle,
} from 'lucide-react';
import { toBanglaDigits } from '../data/banks';
import {
  DEFAULT_MEMBER_TABS,
  isSuperOwnerEmail,
  type AccountStatus,
  type Member,
  type MemberControllableTab,
  type RoleInvite,
  type SocietyUser,
  type UserRole,
} from '../types/ids';
import { ConfirmModal } from './ConfirmModal';

interface RoleManagementViewProps {
  isOwner: boolean;
  users: SocietyUser[];
  invites: RoleInvite[];
  members: Member[];
  memberAllowedTabs: MemberControllableTab[];
  onUpdateMemberTabs: (tabs: MemberControllableTab[]) => Promise<void>;
  onUpdateUserAccess: (
    uid: string,
    patch: {
      role: UserRole;
      accountStatus: AccountStatus;
      linkedMemberId: string;
      syncProfileToMember?: boolean;
    }
  ) => Promise<void>;
  onCreateInvite: (input: {
    email: string;
    role: UserRole;
    linkedMemberId: string;
    note: string;
  }) => Promise<void>;
  onDeleteInvite: (inviteId: string) => Promise<void>;
}

const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Super Admin',
  admin: 'Admin',
  accounts: 'অ্যাকাউন্টস (Accounts)',
  member: 'সদস্য (Member)',
};

const STATUS_LABELS: Record<AccountStatus, string> = {
  active: 'ভেরিফাইড ও সক্রিয়',
  pending: 'ভেরিফিকেশন অপেক্ষমাণ',
  suspended: 'স্থগিত',
};

interface UserDraft {
  role: UserRole;
  accountStatus: AccountStatus;
  linkedMemberId: string;
  syncProfileToMember: boolean;
}

const MEMBER_TAB_OPTIONS: Array<{
  id: MemberControllableTab;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'dashboard',
    label: 'ড্যাশবোর্ড (হোম)',
    description: 'মোট তহবিল, লাভ ও সাধারণ সারসংক্ষেপ দেখা',
    icon: LayoutDashboard,
  },
  {
    id: 'payment',
    label: 'জমা এন্ট্রি',
    description: 'শুধুমাত্র নিজের মাসিক জমা পাঠানো ও ইতিহাস দেখা',
    icon: PlusCircle,
  },
  {
    id: 'members',
    label: 'সদস্য তালিকা',
    description: 'সমিতির সদস্যদের মাসভিত্তিক জমার অবস্থা দেখা',
    icon: Users,
  },
  {
    id: 'investments',
    label: 'বিনিয়োগ ও লাভ-ব্যয়',
    description: 'চলমান ও ক্লোজ বিনিয়োগ এবং লাভের বিবরণ দেখা',
    icon: Briefcase,
  },
  {
    id: 'profile',
    label: 'ব্যক্তিগত প্রোফাইল',
    description: 'নিজের নাম, ছবি ও ব্যক্তিগত তথ্য আপডেট করা',
    icon: UserCircle,
  },
];

export const RoleManagementView: React.FC<RoleManagementViewProps> = ({
  isOwner,
  users,
  invites,
  members,
  memberAllowedTabs,
  onUpdateMemberTabs,
  onUpdateUserAccess,
  onCreateInvite,
  onDeleteInvite,
}) => {
  // Member Tab Control Panel State (Super Admin & Admin)
  const [tabDraft, setTabDraft] = useState<MemberControllableTab[]>(memberAllowedTabs);
  const [savingTabs, setSavingTabs] = useState(false);
  const [tabError, setTabError] = useState<string | null>(null);

  React.useEffect(() => {
    setTabDraft(memberAllowedTabs);
  }, [memberAllowedTabs]);

  // Invite Form State
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('member');
  const [inviteMemberId, setInviteMemberId] = useState('');
  const [inviteNote, setInviteNote] = useState('');
  const [savingInvite, setSavingInvite] = useState(false);

  // Per-user edit drafts
  const [drafts, setDrafts] = useState<Record<string, UserDraft>>({});
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [deletingInviteId, setDeletingInviteId] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { kind: 'delete_invite'; invite: RoleInvite }
    | { kind: 'suspend_user'; userItem: SocietyUser }
    | null
  >(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const normalizedSavedTabs = useMemo(
    () => [...memberAllowedTabs].sort().join(','),
    [memberAllowedTabs]
  );
  const normalizedDraftTabs = useMemo(() => [...tabDraft].sort().join(','), [tabDraft]);
  const tabsDirty = normalizedSavedTabs !== normalizedDraftTabs;

  const toggleMemberTab = (tabId: MemberControllableTab) => {
    setTabError(null);
    setTabDraft((prev) => {
      const exists = prev.includes(tabId);
      if (exists) {
        if (prev.length <= 1) {
          setTabError('সদস্য (Member) রোলের জন্য কমপক্ষে ১টি ট্যাব অবশ্যই চালু রাখতে হবে।');
          return prev;
        }
        return prev.filter((t) => t !== tabId);
      }
      return DEFAULT_MEMBER_TABS.filter((t) => t === tabId || prev.includes(t));
    });
  };

  const handleSaveMemberTabs = async () => {
    setTabError(null);
    if (tabDraft.length === 0) {
      setTabError('কমপক্ষে ১টি ট্যাব নির্বাচন করুন।');
      return;
    }
    setSavingTabs(true);
    try {
      await onUpdateMemberTabs(tabDraft);
    } catch (err) {
      setTabError(err instanceof Error ? err.message : 'ট্যাব অ্যাক্সেস সেভ করতে সমস্যা হয়েছে।');
    } finally {
      setSavingTabs(false);
    }
  };

  const sortedUsers = useMemo(() => {
    const order = { pending: 0, active: 1, suspended: 2 };
    return [...users].sort((a, b) => {
      const diff = order[a.accountStatus] - order[b.accountStatus];
      if (diff !== 0) return diff;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [users]);

  const pendingUsersCount = useMemo(
    () => users.filter((u) => u.accountStatus === 'pending').length,
    [users]
  );

  // Map which memberId is already linked to which active user
  const linkedByMemberId = useMemo(() => {
    const map = new Map<string, SocietyUser>();
    for (const u of users) {
      if (u.accountStatus === 'active' && u.linkedMemberId) {
        map.set(u.linkedMemberId, u);
      }
    }
    return map;
  }, [users]);

  const getDraft = (u: SocietyUser): UserDraft =>
    drafts[u.uid] || {
      role: u.role,
      accountStatus: u.accountStatus,
      linkedMemberId: u.linkedMemberId || u.requestedMemberId || '',
      syncProfileToMember: u.accountStatus === 'pending',
    };

  const setDraftField = (u: SocietyUser, patch: Partial<UserDraft>) => {
    const current = getDraft(u);
    setDrafts((prev) => ({
      ...prev,
      [u.uid]: { ...current, ...patch },
    }));
  };

  const handleCreateInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const email = inviteEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErrorMsg('সঠিক Gmail / ইমেইল ঠিকানা লিখুন।');
      return;
    }

    setSavingInvite(true);
    try {
      await onCreateInvite({
        email,
        role: inviteRole,
        linkedMemberId: inviteMemberId,
        note: inviteNote.trim(),
      });
      setInviteEmail('');
      setInviteRole('member');
      setInviteMemberId('');
      setInviteNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ইনভাইট সেভ করতে সমস্যা হয়েছে।');
    } finally {
      setSavingInvite(false);
    }
  };

  const handleSaveUser = async (u: SocietyUser, override?: Partial<UserDraft>) => {
    setErrorMsg(null);
    const next = { ...getDraft(u), ...(override || {}) };
    setSavingUid(u.uid);
    try {
      await onUpdateUserAccess(u.uid, next);
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[u.uid];
        return copy;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'রোল আপডেট করতে সমস্যা হয়েছে।');
    } finally {
      setSavingUid(null);
    }
  };

  const handleRemoveInvite = async (inviteId: string) => {
    setErrorMsg(null);
    setDeletingInviteId(inviteId);
    try {
      await onDeleteInvite(inviteId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ইনভাইট মুছতে সমস্যা হয়েছে।');
    } finally {
      setDeletingInviteId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <section className="vs-glossy-card rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <UserCog className="w-5 h-5 text-emerald-900 shrink-0" />
            <span>{isOwner ? 'সদস্য ট্যাব কন্ট্রোল ও রোল অ্যাক্সেস' : 'সদস্য ট্যাব অ্যাক্সেস কন্ট্রোল প্যানেল'}</span>
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            {isOwner
              ? 'Super Admin ও Admin মিলে এখান থেকে সদস্য (Member) রোলের ব্যবহারকারীরা কোন কোন ট্যাবে প্রবেশ করতে পারবেন তা নিয়ন্ত্রণ করতে পারবেন এবং নিচে নতুন সদস্য অনুমোদন ও রোল নির্ধারণ করতে পারবেন।'
              : 'Admin হিসেবে আপনি এখান থেকে সদস্য (Member) রোলের ব্যবহারকারীরা অ্যাপের কোন কোন ট্যাব দেখতে পারবেন তা নির্ধারণ করতে পারবেন।'}
          </p>
        </div>

        {isOwner && (
          <div className="grid grid-cols-2 gap-3 shrink-0">
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-center">
              <p className="text-[11px] font-medium text-amber-800">ভেরিফিকেশন বাকি</p>
              <p className="text-lg font-bold text-amber-950 font-mono-num">
                {toBanglaDigits(pendingUsersCount)} জন
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-center">
              <p className="text-[11px] font-medium text-emerald-800">নিবন্ধিত অ্যাকাউন্ট</p>
              <p className="text-lg font-bold text-emerald-950 font-mono-num">
                {toBanglaDigits(users.length)} জন
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Member Tab Access Control Panel (Super Admin & Admin) */}
      <section className="vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-emerald-900 shrink-0" />
              <span>সদস্য (Member) রোলের ট্যাব অ্যাক্সেস কন্ট্রোল প্যানেল</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              সদস্যরা অ্যাপে কোন কোন ট্যাব দেখতে পাবেন তা চালু বা বন্ধ করুন। (Member রোল থেকে কখনোই অন্য সদস্যের জমা দেওয়া যাবে না এবং অনুমোদন/রিপোর্ট/কন্ট্রোল ট্যাব তাদের জন্য বন্ধ থাকবে।)
            </p>
          </div>
          <span className="text-xs font-bold text-emerald-900 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl whitespace-nowrap self-start sm:self-center font-mono-num">
            চালু: {toBanglaDigits(tabDraft.length)} / {toBanglaDigits(MEMBER_TAB_OPTIONS.length)} ট্যাব
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {MEMBER_TAB_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const enabled = tabDraft.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggleMemberTab(opt.id)}
                className={`rounded-2xl p-4 text-left transition-all flex items-start justify-between gap-3 ${
                  enabled
                    ? 'vs-glossy-option border-emerald-400/80 shadow-sm'
                    : 'vs-glossy-option opacity-80'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      enabled ? 'vs-glossy-option-active' : 'vs-glossy-option text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-950">{opt.label}</p>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                      {opt.description}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-lg shrink-0 ${
                    enabled
                      ? 'vs-glossy-option-active'
                      : 'vs-glossy-option text-slate-700'
                  }`}
                >
                  {enabled ? 'চালু' : 'বন্ধ'}
                </span>
              </button>
            );
          })}
        </div>

        {tabError && (
          <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{tabError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              setTabError(null);
              setTabDraft(DEFAULT_MEMBER_TABS);
            }}
            className="vs-glossy-option min-h-[40px] px-3.5 rounded-xl text-xs font-semibold text-slate-700"
          >
            সবগুলো চালু করুন
          </button>
          <button
            type="button"
            disabled={savingTabs || !tabsDirty}
            onClick={handleSaveMemberTabs}
            className="vs-glossy-option-active min-h-[42px] px-5 rounded-xl text-xs font-bold disabled:opacity-45"
          >
            {savingTabs ? 'সেভ হচ্ছে...' : 'ট্যাব অ্যাক্সেস সেভ করুন'}
          </button>
        </div>
      </section>

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {isOwner ? (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Registered Users Verification & RBAC List */}
        <section className="lg:col-span-7 vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              নিবন্ধিত সদস্য ও ভেরিফিকেশন তালিকা
            </h2>
            <span className="text-xs text-slate-500 font-mono-num">
              {toBanglaDigits(users.length)} জন
            </span>
          </div>

          <div className="space-y-3">
            {sortedUsers.map((u) => {
              const isSuperOwnerAccount = isSuperOwnerEmail(u.email);
              const draft = getDraft(u);
              const isDirty =
                draft.role !== u.role ||
                draft.accountStatus !== u.accountStatus ||
                draft.linkedMemberId !== u.linkedMemberId;
              const isSaving = savingUid === u.uid;
              const requestedMember = members.find((m) => m.recordId === u.requestedMemberId);
              const currentLinkedMember = members.find((m) => m.recordId === u.linkedMemberId);

              return (
                <div
                  key={u.uid}
                  className={`rounded-2xl border p-4 space-y-3 ${
                    u.accountStatus === 'pending'
                      ? 'bg-amber-50/75 border-amber-300'
                      : 'bg-slate-50/80 border-slate-200/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {u.photoUrl ? (
                        <img
                          src={u.photoUrl}
                          alt={u.displayName}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-950 font-bold text-xs flex items-center justify-center shrink-0">
                          {u.displayName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {u.displayName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {u.email}
                          {u.phone ? ` · ${u.phone}` : ''}
                        </p>
                        {(u.fatherName || u.presentAddress) && (
                          <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                            {u.fatherName ? `পিতার নাম: ${u.fatherName}` : ''}
                            {u.fatherName && u.presentAddress ? ' · ' : ''}
                            {u.presentAddress ? `ঠিকানা: ${u.presentAddress}` : ''}
                          </p>
                        )}
                        {u.accountStatus === 'pending' && requestedMember && (
                          <p className="text-[11px] font-semibold text-amber-900 mt-0.5 flex items-center gap-1">
                            <Link2 className="w-3 h-3 shrink-0" />
                            <span>অনুরোধকৃত সদস্য নাম: {requestedMember.name}</span>
                          </p>
                        )}
                        {u.accountStatus === 'active' && currentLinkedMember && (
                          <p className="text-[11px] font-semibold text-emerald-800 mt-0.5 flex items-center gap-1">
                            <Link2 className="w-3 h-3 shrink-0" />
                            <span>যুক্ত সদস্য: {currentLinkedMember.name}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`text-[11px] font-bold inline-flex items-center gap-1 ${
                          u.accountStatus === 'active'
                            ? 'text-emerald-800'
                            : u.accountStatus === 'pending'
                              ? 'text-amber-800'
                              : 'text-rose-700'
                        }`}
                      >
                        {u.accountStatus === 'active' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : u.accountStatus === 'pending' ? (
                          <Clock className="w-3.5 h-3.5" />
                        ) : (
                          <Ban className="w-3.5 h-3.5" />
                        )}
                        {STATUS_LABELS[u.accountStatus]}
                      </span>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {ROLE_LABELS[u.role]}
                      </p>
                    </div>
                  </div>

                  {isSuperOwnerAccount ? (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>Super Admin — রোল ও অ্যাক্সেস স্থায়ীভাবে সক্রিয়।</span>
                    </div>
                  ) : (
                    <div className="space-y-3 pt-2 border-t border-slate-200/70">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            বিদ্যমান সদস্যের নাম (Existing Member)
                          </label>
                          <select
                            value={draft.linkedMemberId}
                            onChange={(e) =>
                              setDraftField(u, { linkedMemberId: e.target.value })
                            }
                            className="vs-glossy-select w-full min-h-[40px] px-2.5 rounded-xl text-xs font-medium text-slate-900"
                          >
                            <option value="">-- লিংক নেই --</option>
                            {members.map((m) => {
                              const holder = linkedByMemberId.get(m.recordId);
                              const takenByOther = holder && holder.uid !== u.uid;
                              return (
                                <option key={m.recordId} value={m.recordId}>
                                  {m.name}
                                  {takenByOther ? ` (যুক্ত: ${holder.displayName})` : ''}
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            রোল (Role)
                          </label>
                          <select
                            value={draft.role}
                            onChange={(e) =>
                              setDraftField(u, { role: e.target.value as UserRole })
                            }
                            className="vs-glossy-select w-full min-h-[40px] px-2.5 rounded-xl text-xs font-medium text-slate-900"
                          >
                            <option value="member">সদস্য (Member)</option>
                            <option value="accounts">অ্যাকাউন্টস (Accounts)</option>
                            <option value="admin">Admin</option>
                            <option value="owner">Super Admin</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            অবস্থা (Status)
                          </label>
                          <select
                            value={draft.accountStatus}
                            onChange={(e) =>
                              setDraftField(u, {
                                accountStatus: e.target.value as AccountStatus,
                              })
                            }
                            className="vs-glossy-select w-full min-h-[40px] px-2.5 rounded-xl text-xs font-medium text-slate-900"
                          >
                            <option value="active">ভেরিফাইড (Active)</option>
                            <option value="pending">অপেক্ষমাণ (Pending)</option>
                            <option value="suspended">স্থগিত (Suspended)</option>
                          </select>
                        </div>
                      </div>

                      {draft.linkedMemberId && (u.phone || u.photoUrl || u.presentAddress) && (
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.syncProfileToMember}
                            onChange={(e) =>
                              setDraftField(u, { syncProfileToMember: e.target.checked })
                            }
                            className="w-4 h-4 rounded border-slate-300 text-emerald-900"
                          />
                          <span>
                            যুক্ত করলে সদস্যের মূল রেকর্ডেও মোবাইল নম্বর/ঠিকানা/ছবি সংযুক্ত করুন
                          </span>
                        </label>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {u.accountStatus === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() =>
                                setPendingConfirm({
                                  kind: 'suspend_user',
                                  userItem: u,
                                })
                              }
                              className="vs-glossy-option min-h-[40px] px-3.5 rounded-xl text-xs font-semibold text-rose-700 whitespace-nowrap disabled:opacity-50"
                            >
                              বাতিল / স্থগিত
                            </button>
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() =>
                                handleSaveUser(u, {
                                  accountStatus: 'active',
                                })
                              }
                              className="vs-glossy-option-active min-h-[40px] px-4 rounded-xl text-xs font-bold whitespace-nowrap disabled:opacity-50"
                            >
                              {isSaving
                                ? 'অনুমোদন হচ্ছে...'
                                : 'অনুমোদন (Approve) ও রোল দিন'}
                            </button>
                          </>
                        )}
                        {u.accountStatus !== 'pending' && (
                          <button
                            type="button"
                            disabled={isSaving || !isDirty}
                            onClick={() => handleSaveUser(u)}
                            className="vs-glossy-dark min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap disabled:opacity-40"
                          >
                            {isSaving ? 'আপডেট হচ্ছে...' : 'পরিবর্তন সেভ করুন'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {sortedUsers.length === 0 && (
              <p className="py-8 text-center text-xs text-slate-500">
                এখনো কোনো ব্যবহারকারী নিবন্ধিত হননি।
              </p>
            )}
          </div>
        </section>

        {/* Right: Pre-Approve Member / Accounts Gmail Invites */}
        <section className="lg:col-span-5 space-y-5">
          <div className="vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <MailPlus className="w-4 h-4 text-emerald-900 shrink-0" />
                <span>অগ্রিম Gmail রোল অনুমোদন</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                চাইলে সদস্য বা অ্যাকাউন্টস দায়িত্বপ্রাপ্তের Gmail আগে থেকেই নির্দিষ্ট সদস্যের নামের সাথে যুক্ত করে রাখতে পারেন—প্রথমবার লগইনেই সরাসরি ভেরিফাইড হয়ে প্রবেশ করবেন।
              </p>
            </div>

            <form onSubmit={handleCreateInviteSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gmail / ইমেইল ঠিকানা *
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="member@gmail.com"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-sm text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    রোল *
                  </label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as UserRole)}
                    className="vs-glossy-select w-full min-h-[44px] px-3 rounded-xl text-xs font-semibold text-slate-900"
                  >
                    <option value="member">সদস্য (Member)</option>
                    <option value="accounts">অ্যাকাউন্টস (Accounts)</option>
                    <option value="admin">Admin</option>
                    <option value="owner">Super Admin</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    বিদ্যমান সদস্য লিংক
                  </label>
                  <select
                    value={inviteMemberId}
                    onChange={(e) => setInviteMemberId(e.target.value)}
                    className="vs-glossy-select w-full min-h-[44px] px-3 rounded-xl text-xs font-medium text-slate-900"
                  >
                    <option value="">-- লিংক নেই --</option>
                    {members.map((m) => (
                      <option key={m.recordId} value={m.recordId}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  নোট (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={inviteNote}
                  onChange={(e) => setInviteNote(e.target.value)}
                  placeholder="যেমন: কোষাধ্যক্ষ / Accounts দায়িত্ব"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-xs text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={savingInvite}
                className="vs-glossy-option-active w-full min-h-[44px] rounded-xl text-xs font-bold disabled:opacity-50"
              >
                {savingInvite ? 'সংরক্ষণ হচ্ছে...' : 'অগ্রিম রোল যোগ করুন'}
              </button>
            </form>
          </div>

          <div className="vs-glossy-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">অগ্রিম অনুমোদিত তালিকা</h3>
              <span className="text-xs text-slate-500 font-mono-num">
                {toBanglaDigits(invites.length)} টি
              </span>
            </div>

            <div className="divide-y divide-slate-200/70 max-h-80 overflow-y-auto">
              {invites.map((inv) => {
                const linkedMember = members.find((m) => m.recordId === inv.linkedMemberId);
                return (
                  <div
                    key={inv.inviteId}
                    className="py-3 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{inv.email}</p>
                      <p className="text-slate-500 mt-0.5">
                        {ROLE_LABELS[inv.role]}
                        {linkedMember ? ` · ${linkedMember.name}` : ''}
                      </p>
                      {inv.note && <p className="text-slate-500 mt-0.5">{inv.note}</p>}
                    </div>
                    <button
                      type="button"
                      disabled={deletingInviteId === inv.inviteId}
                      onClick={() =>
                        setPendingConfirm({
                          kind: 'delete_invite',
                          invite: inv,
                        })
                      }
                      aria-label="ইনভাইট মুছুন"
                      className="vs-glossy-option min-w-[36px] min-h-[36px] rounded-xl text-rose-700 flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}

              {invites.length === 0 && (
                <p className="py-6 text-center text-xs text-slate-500">
                  এখনো কোনো অগ্রিম ইমেইল যোগ করা হয়নি।
                </p>
              )}
            </div>
          </div>
        </section>
      </div>
      ) : (
        <section className="vs-glossy-card rounded-2xl p-5 flex items-start gap-3 text-xs text-slate-600 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-emerald-900 shrink-0 mt-0.5" />
          <span>
            নতুন সদস্য অনুমোদন, বিদ্যমান সদস্য লিংক ও রোল পরিবর্তন শুধুমাত্র <strong>Super Admin</strong>-এর জন্য সংরক্ষিত। Admin হিসেবে আপনি উপরে থাকা সদস্যদের ট্যাব অ্যাক্সেস কন্ট্রোল প্যানেল পরিচালনা করতে পারবেন।
          </span>
        </section>
      )}

      <ConfirmModal
        open={Boolean(pendingConfirm)}
        title={
          pendingConfirm?.kind === 'delete_invite'
            ? 'অগ্রিম অনুমোদন রিমোভ করবেন?'
            : 'আবেদন বাতিল / স্থগিত করবেন?'
        }
        description={
          pendingConfirm?.kind === 'delete_invite'
            ? `আপনি কি "${pendingConfirm.invite.email}"-কে অগ্রিম অনুমোদনের তালিকা থেকে রিমোভ করতে চাচ্ছেন?`
            : pendingConfirm
              ? `আপনি কি "${pendingConfirm.userItem.displayName}" (${pendingConfirm.userItem.email})-এর রেজিস্ট্রেশন আবেদন বাতিল ও স্থগিত করতে চাচ্ছেন?`
              : ''
        }
        confirmLabel={
          pendingConfirm?.kind === 'delete_invite' ? 'হ্যাঁ, রিমোভ করুন' : 'হ্যাঁ, বাতিল / স্থগিত করুন'
        }
        destructive
        busy={Boolean(deletingInviteId) || Boolean(savingUid)}
        onConfirm={async () => {
          if (!pendingConfirm) return;
          if (pendingConfirm.kind === 'delete_invite') {
            const id = pendingConfirm.invite.inviteId;
            setPendingConfirm(null);
            await handleRemoveInvite(id);
          } else {
            const target = pendingConfirm.userItem;
            setPendingConfirm(null);
            await handleSaveUser(target, { accountStatus: 'suspended' });
          }
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
};
