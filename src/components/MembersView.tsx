import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  CheckCircle2,
  Clock,
  Shield,
  X,
  ChevronRight,
  Camera,
  CalendarClock,
} from 'lucide-react';
import {
  DEFAULT_CURRENT_MONTH,
  ENTRY_FEE_TAKA,
  formatDateBn,
  formatMonthShortBn,
  formatTaka,
  getSelectableMonths,
  toBanglaDigits,
} from '../data/banks';
import { compressProfileImage } from '../lib/imageUtils';
import { analyzeLatePayments } from '../lib/latePayments';
import { getMemberPaidMonths, getMemberTotalContribution } from '../lib/security';
import type { Member, Payment } from '../types/ids';
import { ConfirmModal } from './ConfirmModal';

interface MembersViewProps {
  canManageMembers?: boolean;
  linkedMemberId?: string;
  canSubmitPayment?: boolean;
  members: Member[];
  payments: Payment[];
  publicLateCountsByMember?: Record<string, number> | null;
  onAddMember: (input: {
    name: string;
    phone: string;
    nid: string;
    address: string;
    photoUrl: string;
    notes: string;
  }) => Promise<void>;
  onUpdateMember: (
    memberId: string,
    patch: {
      name: string;
      phone: string;
      nid: string;
      address: string;
      photoUrl: string;
      notes: string;
    }
  ) => Promise<void>;
  onQuickPayMember: (memberId: string, monthKey: string) => void;
}

export const MembersView: React.FC<MembersViewProps> = ({
  canManageMembers = true,
  linkedMemberId,
  canSubmitPayment = true,
  members,
  payments,
  publicLateCountsByMember = null,
  onAddMember,
  onUpdateMember,
  onQuickPayMember,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'due'>('all');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // Add Member form state
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNid, setNewNid] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [savingNew, setSavingNew] = useState(false);

  // Edit Member state
  const [editMode, setEditMode] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editNid, setEditNid] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editPhotoUrl, setEditPhotoUrl] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [confirmRemovePhotoMode, setConfirmRemovePhotoMode] = useState<'edit' | 'new' | null>(null);

  const monthList = useMemo(() => getSelectableMonths('2024-10', 3), []);

  const lateAnalysis = useMemo(
    () => analyzeLatePayments(members, payments),
    [members, payments]
  );

  const getMemberLateCount = (memberId: string): number => {
    if (!canManageMembers && publicLateCountsByMember !== null) {
      const val = Number(publicLateCountsByMember[memberId] ?? 0);
      return Number.isFinite(val) && val > 0 ? Math.round(val) : 0;
    }
    return lateAnalysis.lateCountsByMember[memberId] ?? 0;
  };

  const handleMemberPhotoPick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'new' | 'edit'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    try {
      const compressed = await compressProfileImage(file);
      if (target === 'new') setNewPhotoUrl(compressed);
      else setEditPhotoUrl(compressed);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'ছবি আপলোড করতে সমস্যা হয়েছে।');
    } finally {
      e.target.value = '';
    }
  };

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (q && !m.name.toLowerCase().includes(q) && !m.phone.includes(q)) return false;
      const paid = getMemberPaidMonths(m.recordId, payments).has(DEFAULT_CURRENT_MONTH);
      if (statusFilter === 'paid') return paid;
      if (statusFilter === 'due') return !paid;
      return true;
    });
  }, [members, payments, search, statusFilter]);

  const selectedMember = useMemo(
    () => members.find((m) => m.recordId === selectedMemberId) || null,
    [members, selectedMemberId]
  );

  const openMemberDetail = (m: Member) => {
    setSelectedMemberId(m.recordId);
    setEditMode(false);
    setPhotoError(null);
    setEditName(m.name);
    setEditPhone(m.phone);
    setEditNid(m.nid);
    setEditAddress(m.address);
    setEditPhotoUrl(m.photoUrl);
    setEditNotes(m.notes);
  };

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSavingNew(true);
    try {
      await onAddMember({
        name: newName.trim(),
        phone: newPhone.trim(),
        nid: newNid.trim(),
        address: newAddress.trim(),
        photoUrl: newPhotoUrl.trim(),
        notes: newNotes.trim(),
      });
      setShowAddModal(false);
      setNewName('');
      setNewPhone('');
      setNewNid('');
      setNewAddress('');
      setNewPhotoUrl('');
      setNewNotes('');
      setPhotoError(null);
    } finally {
      setSavingNew(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember || !editName.trim()) return;
    setSavingEdit(true);
    try {
      await onUpdateMember(selectedMember.recordId, {
        name: editName.trim(),
        phone: editPhone.trim(),
        nid: editNid.trim(),
        address: editAddress.trim(),
        photoUrl: editPhotoUrl.trim(),
        notes: editNotes.trim(),
      });
      setEditMode(false);
      setPhotoError(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const getInitials = (name: string) =>
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('');

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            সদস্য তালিকা ও বিবরণ ({toBanglaDigits(members.length)} জন)
          </h1>
          <p className="text-xs text-slate-500">
            সদস্যদের ব্যক্তিগত তথ্য (ফোন, NID, ছবি) শুধু সুপার অ্যাডমিনের সুরক্ষিত ডেটাবেজে থাকে, Google Sheet-এ যায় না।
          </p>
        </div>

        {canManageMembers && (
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="vs-glossy-option-active min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 shrink-0 whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>নতুন সদস্য</span>
          </button>
        )}
      </div>

      {/* Search + Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="সদস্যের নাম বা মোবাইল নম্বর খুঁজুন..."
            className="vs-glossy-card w-full min-h-[46px] pl-10 pr-4 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
          />
        </div>

        <div className="vs-glossy-segment flex items-center gap-1.5 p-1.5 rounded-2xl shrink-0 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'সবাই' },
              { id: 'paid', label: 'ডিসেম্বর Paid' },
              { id: 'due', label: 'ডিসেম্বর Due' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
                statusFilter === f.id
                  ? 'vs-glossy-option-active'
                  : 'vs-glossy-option text-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Members List */}
      <div className="vs-glossy-card rounded-2xl divide-y divide-slate-200/70 overflow-hidden">
        {filteredMembers.map((member) => {
          const paidMonths = getMemberPaidMonths(member.recordId, payments);
          const total = getMemberTotalContribution(member, payments);
          const isDecPaid = paidMonths.has(DEFAULT_CURRENT_MONTH);

          return (
            <button
              key={member.recordId}
              type="button"
              onClick={() => openMemberDetail(member)}
              className="w-full min-h-[68px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                {member.photoUrl ? (
                  <img
                    src={member.photoUrl}
                    alt={member.name}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-950 font-display font-bold text-xs flex items-center justify-center shrink-0">
                    {getInitials(member.name)}
                  </div>
                )}

                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {member.name}
                  </p>
                  <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                    <span className="font-mono-num">{toBanglaDigits(paidMonths.size)} মাস জমা</span>
                    <span aria-hidden="true">·</span>
                    {isDecPaid ? (
                      <span className="text-emerald-800 inline-flex items-center gap-1 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" /> ডিসেম্বর Paid
                      </span>
                    ) : (
                      <span className="text-amber-800 inline-flex items-center gap-1 font-medium">
                        <Clock className="w-3.5 h-3.5" /> ডিসেম্বর Due
                      </span>
                    )}
                    {getMemberLateCount(member.recordId) > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-rose-700 font-semibold font-mono-num">
                          {toBanglaDigits(getMemberLateCount(member.recordId))} মাস লেট
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-sm font-bold text-slate-900 font-mono-num">
                  {formatTaka(total)}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            </button>
          );
        })}

        {filteredMembers.length === 0 && (
          <p className="py-10 text-center text-sm text-slate-500">
            কোনো সদস্য খুঁজে পাওয়া যায়নি।
          </p>
        )}
      </div>

      {/* Member Detail Sheet/Modal */}
      {selectedMember && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="vs-glossy-card w-full sm:max-w-xl max-h-[90dvh] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {selectedMember.photoUrl ? (
                  <img
                    src={selectedMember.photoUrl}
                    alt={selectedMember.name}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-emerald-900 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                    {getInitials(selectedMember.name)}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    {selectedMember.name}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono-num">
                    মোট জমা: {formatTaka(getMemberTotalContribution(selectedMember, payments))}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMemberId(null)}
                aria-label="বন্ধ করুন"
                className="vs-glossy-option min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {/* Late Monthly Payment Status & 15th Deadline Reminder */}
              {(() => {
                const lateCnt = getMemberLateCount(selectedMember.recordId);
                return (
                  <div
                    className={`rounded-2xl border p-3.5 flex items-start gap-2.5 text-xs ${
                      lateCnt > 0
                        ? 'bg-rose-50/90 border-rose-200 text-rose-950'
                        : 'bg-emerald-50/85 border-emerald-200 text-emerald-950'
                    }`}
                  >
                    <CalendarClock
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        lateCnt > 0 ? 'text-rose-700' : 'text-emerald-800'
                      }`}
                    />
                    <div className="space-y-0.5 leading-relaxed">
                      <p className="font-bold">
                        {lateCnt > 0
                          ? `বিলম্বিত (লেট) মাসিক পেমেন্ট: ${toBanglaDigits(lateCnt)} মাস`
                          : 'বিলম্বিত পেমেন্ট: নেই (সময়মতো পরিশোধ)'}
                      </p>
                      <p className={lateCnt > 0 ? 'text-rose-800' : 'text-emerald-800'}>
                        প্রতি মাসের পেমেন্ট প্রতি মাসের ১৫ তারিখের মধ্যে করার জন্য বিনীত অনুরোধ করা হচ্ছে।
                      </p>
                    </div>
                  </div>
                );
              })()}

              {/* Private Profile Section */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-emerald-800" />
                    {canManageMembers
                      ? 'ব্যক্তিগত তথ্য (শুধু আপনার অ্যাপে সুরক্ষিত)'
                      : 'সদস্য পরিচিতি (গোপনীয়তা সুরক্ষিত)'}
                  </span>
                  {canManageMembers && (
                    <button
                      type="button"
                      onClick={() => setEditMode(!editMode)}
                      className="vs-glossy-option min-h-[34px] px-3 rounded-xl text-xs font-semibold text-emerald-900"
                    >
                      {editMode ? 'বাতিল' : 'তথ্য / ছবি সম্পাদনা'}
                    </button>
                  )}
                </div>

                {editMode ? (
                  <form onSubmit={handleSaveEdit} className="space-y-3">
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="সদস্যের নাম"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="tel"
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        placeholder="মোবাইল নম্বর"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-mono-num"
                      />
                      <input
                        type="text"
                        value={editNid}
                        onChange={(e) => setEditNid(e.target.value)}
                        placeholder="NID নম্বর"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-mono-num"
                      />
                    </div>
                    <input
                      type="text"
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      placeholder="ঠিকানা"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm"
                    />
                    <div className="flex items-center gap-3">
                      {editPhotoUrl && (
                        <img
                          src={editPhotoUrl}
                          alt={editName}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-2xl object-cover border border-slate-200 shrink-0 bg-white"
                        />
                      )}
                      <label className="vs-glossy-option flex-1 min-h-[42px] px-3 rounded-xl text-xs font-semibold text-slate-800 flex items-center justify-center gap-2 cursor-pointer">
                        <Camera className="w-4 h-4 text-emerald-800 shrink-0" />
                        <span>গ্যালারি থেকে ছবি নির্বাচন করুন</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleMemberPhotoPick(e, 'edit')}
                          className="hidden"
                        />
                      </label>
                      {editPhotoUrl && (
                        <button
                          type="button"
                          onClick={() => setConfirmRemovePhotoMode('edit')}
                          className="vs-glossy-option min-h-[42px] px-3 rounded-xl text-xs font-semibold text-rose-700 shrink-0"
                        >
                          মুছুন
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={editPhotoUrl.startsWith('data:image/') ? '' : editPhotoUrl}
                      onChange={(e) => setEditPhotoUrl(e.target.value)}
                      placeholder={
                        editPhotoUrl.startsWith('data:image/')
                          ? 'ডিভাইস থেকে ছবি যুক্ত আছে (বদলাতে লিংক দিন)'
                          : 'অথবা প্রোফাইল ছবির লিংক (URL)'
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm"
                    />
                    {photoError && (
                      <p className="text-xs text-rose-700">{photoError}</p>
                    )}
                    <input
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="নোট"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm"
                    />
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="vs-glossy-option-active w-full min-h-[44px] rounded-xl text-xs font-semibold"
                    >
                      {savingEdit ? 'আপডেট হচ্ছে...' : 'প্রোফাইল আপডেট করুন'}
                    </button>
                  </form>
                ) : canManageMembers ? (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500">মোবাইল:</span>{' '}
                      <span className="font-medium text-slate-900 font-mono-num">
                        {selectedMember.phone || 'যোগ করা হয়নি'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">NID:</span>{' '}
                      <span className="font-medium text-slate-900 font-mono-num">
                        {selectedMember.nid || 'যোগ করা হয়নি'}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-500">ঠিকানা:</span>{' '}
                      <span className="font-medium text-slate-900">
                        {selectedMember.address || 'যোগ করা হয়নি'}
                      </span>
                    </div>
                    {selectedMember.notes && (
                      <div className="col-span-2 text-slate-600">
                        নোট: {selectedMember.notes}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-600">
                    যোগদান: {formatMonthShortBn(selectedMember.joinMonth)} · গোপনীয়তার স্বার্থে ফোন ও NID শুধু সুপার অ্যাডমিন ও অ্যাকাউন্টসের জন্য সংরক্ষিত।
                  </p>
                )}
              </div>

              {/* Month-by-Month Ledger */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-slate-900">মাসভিত্তিক জমার অবস্থা</h4>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                  {monthList.map((ym) => {
                    const paid = getMemberPaidMonths(selectedMember.recordId, payments).has(ym);
                    return (
                      <div
                        key={ym}
                        className={`px-2 py-2 rounded-lg text-[11px] font-medium text-center ${
                          paid
                            ? 'vs-glossy-option-active'
                            : 'vs-glossy-option text-slate-600'
                        }`}
                      >
                        {formatMonthShortBn(ym)} · {paid ? '✓' : 'বাকি'}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Member Payment Records */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-slate-900">পেমেন্ট রেকর্ড</h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {payments
                    .filter((p) => p.memberId === selectedMember.recordId)
                    .map((p) => (
                      <div key={p.recordId} className="p-3 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {p.method} · {toBanglaDigits(p.months.length)} মাস
                          </p>
                          <p className="text-slate-500">{formatDateBn(p.reflectDate || p.paymentDate)}</p>
                        </div>
                        <span
                          className={`font-bold font-mono-num ${
                            p.status === 'cancelled' ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {formatTaka(p.amount)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            {(canManageMembers || (linkedMemberId === selectedMember.recordId && canSubmitPayment)) && (
              <div className="p-4 border-t border-slate-200/70 bg-white/60">
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedMember.recordId;
                    setSelectedMemberId(null);
                    onQuickPayMember(id, DEFAULT_CURRENT_MONTH);
                  }}
                  className="vs-glossy-option-active w-full min-h-[46px] rounded-xl text-sm font-semibold"
                >
                  {canManageMembers ? 'এই সদস্যের নতুন জমা এন্ট্রি দিন' : 'আপনার নিজের জমা এন্ট্রি পাঠান'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Member Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="vs-glossy-card w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">নতুন সদস্য যোগ করুন</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="বন্ধ করুন"
                className="vs-glossy-option min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveNew} className="space-y-3">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="সদস্যের পূর্ণ নাম *"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="মোবাইল নম্বর"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm font-mono-num"
              />
              <input
                type="text"
                value={newNid}
                onChange={(e) => setNewNid(e.target.value)}
                placeholder="NID নম্বর"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm font-mono-num"
              />
              <input
                type="text"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                placeholder="ঠিকানা"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
              />
              <div className="flex items-center gap-3">
                {newPhotoUrl && (
                  <img
                    src={newPhotoUrl}
                    alt={newName || 'Preview'}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-2xl object-cover border border-slate-200 shrink-0 bg-white"
                  />
                )}
                <label className="vs-glossy-option flex-1 min-h-[44px] px-3 rounded-xl text-xs font-semibold text-slate-800 flex items-center justify-center gap-2 cursor-pointer">
                  <Camera className="w-4 h-4 text-emerald-800 shrink-0" />
                  <span>প্রোফাইল ছবি আপলোড (ঐচ্ছিক)</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleMemberPhotoPick(e, 'new')}
                    className="hidden"
                  />
                </label>
                {newPhotoUrl && (
                  <button
                    type="button"
                    onClick={() => setConfirmRemovePhotoMode('new')}
                    className="vs-glossy-option min-h-[44px] px-3 rounded-xl text-xs font-semibold text-rose-700 shrink-0"
                  >
                    মুছুন
                  </button>
                )}
              </div>
              <input
                type="text"
                value={newPhotoUrl.startsWith('data:image/') ? '' : newPhotoUrl}
                onChange={(e) => setNewPhotoUrl(e.target.value)}
                placeholder={
                  newPhotoUrl.startsWith('data:image/')
                    ? 'ডিভাইস থেকে ছবি যুক্ত আছে'
                    : 'অথবা ছবির লিংক (URL)'
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
              />
              {photoError && <p className="text-xs text-rose-700">{photoError}</p>}
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="নোট"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
              />
              <p className="text-xs text-slate-500">
                এন্ট্রি ফি: {formatTaka(ENTRY_FEE_TAKA)} (হিসাবভুক্ত হবে)
              </p>
              <button
                type="submit"
                disabled={savingNew}
                className="vs-glossy-option-active w-full min-h-[46px] rounded-xl text-sm font-semibold"
              >
                {savingNew ? 'সেভ হচ্ছে...' : 'সদস্য সেভ করুন'}
              </button>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmRemovePhotoMode)}
        title="প্রোফাইল ছবি রিমোভ করবেন?"
        description="আপনি কি সদস্যের প্রোফাইল ছবিটি রিমোভ করতে চাচ্ছেন?"
        confirmLabel="হ্যাঁ, রিমোভ করুন"
        destructive
        onConfirm={() => {
          if (confirmRemovePhotoMode === 'edit') setEditPhotoUrl('');
          if (confirmRemovePhotoMode === 'new') setNewPhotoUrl('');
          setConfirmRemovePhotoMode(null);
        }}
        onCancel={() => setConfirmRemovePhotoMode(null)}
      />
    </div>
  );
};
