import React, { useMemo, useState } from 'react';
import {
  Plus,
  CheckCircle2,
  Clock,
  FileText,
  ExternalLink,
  Trash2,
  X,
  Landmark,
  Store,
  Sprout,
  Building2,
  Fish,
  Briefcase,
  TrendingUp,
  ChevronRight,
  Pencil,
  Phone,
  MapPin,
  Ruler,
  Hash,
  Users,
  ShieldCheck,
  Paperclip,
  Upload,
  Image as ImageIcon,
  Search,
  Lock,
} from 'lucide-react';
import { formatDateBn, formatTaka, toBanglaDigits } from '../data/banks';
import { compressDocumentImage } from '../lib/imageUtils';
import type {
  DocumentCategory,
  DocumentRelation,
  IncomeExpense,
  Investment,
  InvestmentProjectType,
  Member,
  SocietyDocument,
  TransactionType,
} from '../types/ids';

export interface InvestmentPayload {
  title: string;
  date: string;
  amount: number;
  projectType: InvestmentProjectType;
  partyName: string;
  partyPhone: string;
  locationAddress: string;
  landArea: string;
  dagNumber: string;
  witnesses: string;
  ownershipDetails: string;
  notes: string;
}

interface InvestmentsViewProps {
  canManageLedger?: boolean;
  investments: Investment[];
  transactions: IncomeExpense[];
  documents: SocietyDocument[];
  members: Member[];
  onAddInvestment: (input: InvestmentPayload) => Promise<void>;
  onUpdateInvestment: (investmentId: string, patch: InvestmentPayload) => Promise<void>;
  onRequestMarkInvestmentReturned: (inv: Investment) => void;
  onRequestMarkInvestmentUnpaid: (inv: Investment) => void;
  onAddTransaction: (input: {
    type: TransactionType;
    title: string;
    investmentId: string;
    amount: number;
    receiveDate: string;
    handledBy: string;
    notes: string;
  }) => Promise<void>;
  onUpdateTransaction: (
    tx: IncomeExpense,
    patch: {
      title: string;
      investmentId: string;
      amount: number;
      receiveDate: string;
      handledBy: string;
      notes: string;
    }
  ) => Promise<void>;
  onRequestCancelTransaction: (tx: IncomeExpense) => void;
  onAddDocument: (input: {
    title: string;
    category: DocumentCategory;
    url: string;
    fileName: string;
    relatedType: DocumentRelation;
    relatedId: string;
    notes: string;
  }) => Promise<void>;
  onRequestDeleteDocument: (docItem: SocietyDocument) => void;
}

const PROJECT_TYPE_META: Record<
  InvestmentProjectType,
  {
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeBg: string;
    badgeText: string;
  }
> = {
  land: {
    label: 'জমি কন্ডিশন',
    shortLabel: 'জমি কন্ডিশন',
    icon: Landmark,
    badgeBg: 'bg-amber-50 border-amber-200/80',
    badgeText: 'text-amber-900',
  },
  land_purchase: {
    label: 'জমি ক্রয়',
    shortLabel: 'জমি ক্রয়',
    icon: MapPin,
    badgeBg: 'bg-teal-50 border-teal-200/80',
    badgeText: 'text-teal-900',
  },
  business: {
    label: 'ব্যবসা / বাণিজ্য',
    shortLabel: 'ব্যবসা',
    icon: Store,
    badgeBg: 'bg-sky-50 border-sky-200/80',
    badgeText: 'text-sky-900',
  },
  agriculture: {
    label: 'কৃষি / ফসল প্রকল্প',
    shortLabel: 'কৃষি',
    icon: Sprout,
    badgeBg: 'bg-emerald-50 border-emerald-200/80',
    badgeText: 'text-emerald-900',
  },
  shop_property: {
    label: 'দোকান / ফ্ল্যাট / ভাড়া',
    shortLabel: 'দোকান / সম্পত্তি',
    icon: Building2,
    badgeBg: 'bg-indigo-50 border-indigo-200/80',
    badgeText: 'text-indigo-900',
  },
  fishery_livestock: {
    label: 'মৎস্য / পশু খামার',
    shortLabel: 'মৎস্য / খামার',
    icon: Fish,
    badgeBg: 'bg-cyan-50 border-cyan-200/80',
    badgeText: 'text-cyan-900',
  },
  other: {
    label: 'অন্যান্য বিনিয়োগ',
    shortLabel: 'অন্যান্য',
    icon: Briefcase,
    badgeBg: 'bg-slate-100 border-slate-200/80',
    badgeText: 'text-slate-800',
  },
};

const PROJECT_TYPES: InvestmentProjectType[] = [
  'land',
  'land_purchase',
  'business',
  'agriculture',
  'shop_property',
  'fishery_livestock',
  'other',
];

function getProjectType(inv?: Investment | null): InvestmentProjectType {
  if (inv?.projectType && PROJECT_TYPE_META[inv.projectType]) {
    return inv.projectType;
  }
  return 'other';
}

export const InvestmentsView: React.FC<InvestmentsViewProps> = ({
  canManageLedger = true,
  investments,
  transactions,
  documents,
  members,
  onAddInvestment,
  onUpdateInvestment,
  onRequestMarkInvestmentReturned,
  onRequestMarkInvestmentUnpaid,
  onAddTransaction,
  onUpdateTransaction,
  onRequestCancelTransaction,
  onAddDocument,
  onRequestDeleteDocument,
}) => {
  const [subTab, setSubTab] = useState<'investments' | 'profit_expense' | 'documents'>('investments');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'DUE' | 'Paid'>('all');

  // Investment detail drawer/modal
  const [selectedInvId, setSelectedInvId] = useState<string | null>(null);
  const [detailEditMode, setDetailEditMode] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editProjectType, setEditProjectType] = useState<InvestmentProjectType>('land');
  const [editPartyName, setEditPartyName] = useState('');
  const [editPartyPhone, setEditPartyPhone] = useState('');
  const [editLocationAddress, setEditLocationAddress] = useState('');
  const [editLandArea, setEditLandArea] = useState('');
  const [editDagNumber, setEditDagNumber] = useState('');
  const [editWitnesses, setEditWitnesses] = useState('');
  const [editOwnershipDetails, setEditOwnershipDetails] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingDetailEdit, setSavingDetailEdit] = useState(false);

  // Quick attachment form inside investment detail
  const [showInlineAttach, setShowInlineAttach] = useState(false);
  const [attTitle, setAttTitle] = useState('');
  const [attCategory, setAttCategory] = useState<DocumentCategory>('image');
  const [attUrl, setAttUrl] = useState('');
  const [attFileName, setAttFileName] = useState('');
  const [attNotes, setAttNotes] = useState('');
  const [attBusy, setAttBusy] = useState(false);
  const [attError, setAttError] = useState<string | null>(null);

  // Lightbox preview for attached images
  const [previewDoc, setPreviewDoc] = useState<SocietyDocument | null>(null);

  // New Investment modal
  const [showInvModal, setShowInvModal] = useState(false);
  const [invTitle, setInvTitle] = useState('');
  const [invDate, setInvDate] = useState(new Date().toISOString().slice(0, 10));
  const [invAmount, setInvAmount] = useState('');
  const [invProjectType, setInvProjectType] = useState<InvestmentProjectType>('land');
  const [invPartyName, setInvPartyName] = useState('');
  const [invPartyPhone, setInvPartyPhone] = useState('');
  const [invLocationAddress, setInvLocationAddress] = useState('');
  const [invLandArea, setInvLandArea] = useState('');
  const [invDagNumber, setInvDagNumber] = useState('');
  const [invWitnesses, setInvWitnesses] = useState('');
  const [invOwnershipDetails, setInvOwnershipDetails] = useState('');
  const [invNotes, setInvNotes] = useState('');
  const [savingInv, setSavingInv] = useState(false);

  // Profit / Expense modal (Add)
  const [showTxModal, setShowTxModal] = useState(false);
  const [txType, setTxType] = useState<TransactionType>('profit');
  const [txTitle, setTxTitle] = useState('');
  const [txInvId, setTxInvId] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState('');
  const [txHandledBySelect, setTxHandledBySelect] = useState('');
  const [txHandledByCustom, setTxHandledByCustom] = useState('');
  const [txNotes, setTxNotes] = useState('');
  const [savingTx, setSavingTx] = useState(false);

  // Profit / Expense Edit modal
  const [editingTx, setEditingTx] = useState<IncomeExpense | null>(null);
  const [editTxTitle, setEditTxTitle] = useState('');
  const [editTxInvId, setEditTxInvId] = useState('');
  const [editTxAmount, setEditTxAmount] = useState('');
  const [editTxDate, setEditTxDate] = useState('');
  const [editTxHandledBySelect, setEditTxHandledBySelect] = useState('');
  const [editTxHandledByCustom, setEditTxHandledByCustom] = useState('');
  const [editTxNotes, setEditTxNotes] = useState('');
  const [savingEditTx, setSavingEditTx] = useState(false);

  // Document modal (general tab)
  const [showDocModal, setShowDocModal] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<DocumentCategory>('pdf');
  const [docUrl, setDocUrl] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [docRelatedType, setDocRelatedType] = useState<DocumentRelation>('general');
  const [docRelatedId, setDocRelatedId] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [savingDoc, setSavingDoc] = useState(false);

  const activeProfits = useMemo(
    () => transactions.filter((t) => t.type === 'profit' && t.status === 'active'),
    [transactions]
  );
  const activeExpenses = useMemo(
    () => transactions.filter((t) => t.type === 'expense' && t.status === 'active'),
    [transactions]
  );

  const profitByInvestmentId = useMemo(() => {
    const map: Record<string, { total: number; count: number; items: IncomeExpense[] }> = {};
    for (const tx of activeProfits) {
      if (!tx.investmentId) continue;
      if (!map[tx.investmentId]) {
        map[tx.investmentId] = { total: 0, count: 0, items: [] };
      }
      map[tx.investmentId].total += tx.amount;
      map[tx.investmentId].count += 1;
      map[tx.investmentId].items.push(tx);
    }
    return map;
  }, [activeProfits]);

  const docsByInvestmentId = useMemo(() => {
    const map: Record<string, SocietyDocument[]> = {};
    for (const d of documents) {
      if (d.relatedType === 'investment' && d.relatedId) {
        if (!map[d.relatedId]) map[d.relatedId] = [];
        map[d.relatedId].push(d);
      }
    }
    return map;
  }, [documents]);

  const summaryStats = useMemo(() => {
    const totalInvested = investments.reduce((s, i) => s + i.amount, 0);
    const totalReturned = investments.reduce((s, i) => s + i.returnedAmount, 0);
    const totalDue = Math.max(0, totalInvested - totalReturned);
    const totalProfitAll = activeProfits.reduce((s, t) => s + t.amount, 0);
    return { totalInvested, totalReturned, totalDue, totalProfitAll };
  }, [investments, activeProfits]);

  const filteredInvestments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return investments.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.title.toLowerCase().includes(q) ||
        (inv.partyName || '').toLowerCase().includes(q) ||
        (inv.locationAddress || '').toLowerCase().includes(q) ||
        (inv.dagNumber || '').toLowerCase().includes(q) ||
        inv.notes.toLowerCase().includes(q)
      );
    });
  }, [investments, search, statusFilter]);

  const selectedInv = useMemo(
    () => investments.find((i) => i.recordId === selectedInvId) || null,
    [investments, selectedInvId]
  );

  const openInvestmentDetail = (inv: Investment, startInEdit = false) => {
    setSelectedInvId(inv.recordId);
    setDetailEditMode(startInEdit && canManageLedger);
    setEditTitle(inv.title);
    setEditDate(inv.date);
    setEditAmount(String(inv.amount));
    setEditProjectType(getProjectType(inv));
    setEditPartyName(inv.partyName || '');
    setEditPartyPhone(inv.partyPhone || '');
    setEditLocationAddress(inv.locationAddress || '');
    setEditLandArea(inv.landArea || '');
    setEditDagNumber(inv.dagNumber || '');
    setEditWitnesses(inv.witnesses || '');
    setEditOwnershipDetails(inv.ownershipDetails || '');
    setEditNotes(inv.notes || '');
    setShowInlineAttach(false);
    setAttError(null);
  };

  const handleSaveDetailEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInv || !canManageLedger) return;
    const amt = Math.round(Number(editAmount));
    if (!editTitle.trim() || !amt || amt <= 0) return;

    setSavingDetailEdit(true);
    try {
      await onUpdateInvestment(selectedInv.recordId, {
        title: editTitle.trim(),
        date: editDate,
        amount: amt,
        projectType: editProjectType,
        partyName: editPartyName.trim(),
        partyPhone: editPartyPhone.trim(),
        locationAddress: editLocationAddress.trim(),
        landArea: editLandArea.trim(),
        dagNumber: editDagNumber.trim(),
        witnesses: editWitnesses.trim(),
        ownershipDetails: editOwnershipDetails.trim(),
        notes: editNotes.trim(),
      });
      setDetailEditMode(false);
    } finally {
      setSavingDetailEdit(false);
    }
  };

  const handleInlineAttachmentFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttError(null);
    setAttFileName(file.name);
    if (!attTitle.trim()) {
      setAttTitle(file.name.replace(/\.[^.]+$/, ''));
    }

    if (file.type.startsWith('image/')) {
      setAttCategory('image');
      setAttBusy(true);
      try {
        const compressed = await compressDocumentImage(file);
        setAttUrl(compressed);
      } catch (err) {
        setAttError(err instanceof Error ? err.message : 'ছবি প্রসেস করা যায়নি।');
      } finally {
        setAttBusy(false);
      }
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext === 'pdf') setAttCategory('pdf');
    else if (['doc', 'docx'].includes(ext)) setAttCategory('word');
    else if (['xls', 'xlsx', 'csv'].includes(ext)) setAttCategory('excel');
    else setAttCategory('link');
  };

  const handleSaveInlineAttachment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInv || !canManageLedger || !attTitle.trim()) return;
    setAttBusy(true);
    setAttError(null);
    try {
      await onAddDocument({
        title: attTitle.trim(),
        category: attCategory,
        url: attUrl.trim(),
        fileName: attFileName.trim(),
        relatedType: 'investment',
        relatedId: selectedInv.recordId,
        notes: attNotes.trim(),
      });
      setAttTitle('');
      setAttUrl('');
      setAttFileName('');
      setAttNotes('');
      setShowInlineAttach(false);
    } catch (err) {
      setAttError(err instanceof Error ? err.message : 'দলিল সংরক্ষণ করা যায়নি।');
    } finally {
      setAttBusy(false);
    }
  };

  const handleSaveInv = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.round(Number(invAmount));
    if (!invTitle.trim() || !amt || amt <= 0) return;
    setSavingInv(true);
    try {
      await onAddInvestment({
        title: invTitle.trim(),
        date: invDate,
        amount: amt,
        projectType: invProjectType,
        partyName: invPartyName.trim(),
        partyPhone: invPartyPhone.trim(),
        locationAddress: invLocationAddress.trim(),
        landArea: invLandArea.trim(),
        dagNumber: invDagNumber.trim(),
        witnesses: invWitnesses.trim(),
        ownershipDetails: invOwnershipDetails.trim(),
        notes: invNotes.trim(),
      });
      setShowInvModal(false);
      setInvTitle('');
      setInvAmount('');
      setInvProjectType('land');
      setInvPartyName('');
      setInvPartyPhone('');
      setInvLocationAddress('');
      setInvLandArea('');
      setInvDagNumber('');
      setInvWitnesses('');
      setInvOwnershipDetails('');
      setInvNotes('');
    } finally {
      setSavingInv(false);
    }
  };

  const resolveHandledByValue = (selectVal: string, customVal: string) =>
    selectVal === '__custom__' ? customVal.trim() : selectVal.trim();

  const openTxEditModal = (tx: IncomeExpense) => {
    setEditingTx(tx);
    setEditTxTitle(tx.title);
    setEditTxInvId(tx.investmentId || '');
    setEditTxAmount(String(tx.amount));
    setEditTxDate(tx.receiveDate || '');
    setEditTxNotes(tx.notes || '');
    const hb = (tx.handledBy || '').trim();
    if (!hb) {
      setEditTxHandledBySelect('');
      setEditTxHandledByCustom('');
    } else if (members.some((m) => m.name === hb)) {
      setEditTxHandledBySelect(hb);
      setEditTxHandledByCustom('');
    } else {
      setEditTxHandledBySelect('__custom__');
      setEditTxHandledByCustom(hb);
    }
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.round(Number(txAmount));
    if (!txTitle.trim() || !amt || amt <= 0) return;
    setSavingTx(true);
    try {
      await onAddTransaction({
        type: txType,
        title: txTitle.trim(),
        investmentId: txType === 'profit' ? txInvId : '',
        amount: amt,
        receiveDate: txDate,
        handledBy: resolveHandledByValue(txHandledBySelect, txHandledByCustom),
        notes: txNotes.trim(),
      });
      setShowTxModal(false);
      setTxTitle('');
      setTxInvId('');
      setTxAmount('');
      setTxDate('');
      setTxHandledBySelect('');
      setTxHandledByCustom('');
      setTxNotes('');
    } finally {
      setSavingTx(false);
    }
  };

  const handleSaveEditTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx || !canManageLedger) return;
    const amt = Math.round(Number(editTxAmount));
    if (!editTxTitle.trim() || !amt || amt <= 0) return;
    setSavingEditTx(true);
    try {
      await onUpdateTransaction(editingTx, {
        title: editTxTitle.trim(),
        investmentId: editingTx.type === 'profit' ? editTxInvId : '',
        amount: amt,
        receiveDate: editTxDate,
        handledBy: resolveHandledByValue(editTxHandledBySelect, editTxHandledByCustom),
        notes: editTxNotes.trim(),
      });
      setEditingTx(null);
    } finally {
      setSavingEditTx(false);
    }
  };

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim()) return;
    setSavingDoc(true);
    try {
      await onAddDocument({
        title: docTitle.trim(),
        category: docCategory,
        url: docUrl.trim(),
        fileName: docFileName.trim(),
        relatedType: docRelatedType,
        relatedId: docRelatedId,
        notes: docNotes.trim(),
      });
      setShowDocModal(false);
      setDocTitle('');
      setDocUrl('');
      setDocFileName('');
      setDocNotes('');
    } finally {
      setSavingDoc(false);
    }
  };

  const handleLocalFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocFileName(file.name);
    if (!docTitle) {
      setDocTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    if (file.type.startsWith('image/')) {
      setDocCategory('image');
      try {
        const compressed = await compressDocumentImage(file);
        setDocUrl(compressed);
      } catch {
        // leave url editable if compression fails
      }
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext === 'pdf') setDocCategory('pdf');
    else if (['doc', 'docx'].includes(ext)) setDocCategory('word');
    else if (['xls', 'xlsx', 'csv'].includes(ext)) setDocCategory('excel');
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation Segmented Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="vs-glossy-segment flex items-center gap-1.5 p-1.5 rounded-2xl overflow-x-auto">
          {(
            [
              { id: 'investments', label: `বিনিয়োগ (${toBanglaDigits(investments.length)})` },
              { id: 'profit_expense', label: 'লাভ ও ব্যয়' },
              ...(canManageLedger
                ? [{ id: 'documents' as const, label: `দলিল (${toBanglaDigits(documents.length)})` }]
                : []),
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
                subTab === t.id
                  ? 'vs-glossy-option-active'
                  : 'vs-glossy-option text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {canManageLedger && (
          <div>
            {subTab === 'investments' && (
              <button
                type="button"
                onClick={() => setShowInvModal(true)}
                className="vs-glossy-option-active min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>নতুন বিনিয়োগ</span>
              </button>
            )}
            {subTab === 'profit_expense' && (
              <button
                type="button"
                onClick={() => setShowTxModal(true)}
                className="vs-glossy-option-active min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>লাভ / ব্যয় যোগ করুন</span>
              </button>
            )}
            {subTab === 'documents' && (
              <button
                type="button"
                onClick={() => setShowDocModal(true)}
                className="vs-glossy-option-active min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>দলিল / লিংক যোগ করুন</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: Investments Overview */}
      {subTab === 'investments' && (
        <div className="space-y-4">
          {/* Top Overview Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="vs-glossy-card rounded-2xl p-4">
              <p className="text-[11px] font-medium text-slate-500">মোট বিনিয়োগ</p>
              <p className="text-lg sm:text-xl font-display font-extrabold text-slate-950 font-mono-num mt-1">
                {formatTaka(summaryStats.totalInvested)}
              </p>
            </div>
            <div className="vs-glossy-card rounded-2xl p-4">
              <p className="text-[11px] font-medium text-slate-500">চলমান বিনিয়োগ</p>
              <p className="text-lg sm:text-xl font-display font-extrabold text-amber-800 font-mono-num mt-1">
                {formatTaka(summaryStats.totalDue)}
              </p>
            </div>
            <div className="vs-glossy-card rounded-2xl p-4">
              <p className="text-[11px] font-medium text-slate-500">ক্লোজ বিনিয়োগ</p>
              <p className="text-lg sm:text-xl font-display font-extrabold text-slate-900 font-mono-num mt-1">
                {formatTaka(summaryStats.totalReturned)}
              </p>
            </div>
            <div className="vs-glossy-card rounded-2xl p-4">
              <p className="text-[11px] font-medium text-slate-500">বিনিয়োগ থেকে মোট লাভ</p>
              <p className="text-lg sm:text-xl font-display font-extrabold text-emerald-800 font-mono-num mt-1">
                {formatTaka(summaryStats.totalProfitAll)}
              </p>
            </div>
          </div>

          {/* Search & Status Filter */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="প্রকল্প, মালিকের নাম, এলাকা বা দাগ নম্বর খুঁজুন..."
                className="vs-glossy-card w-full min-h-[44px] pl-10 pr-4 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>
            <div className="vs-glossy-segment flex items-center gap-1.5 p-1.5 rounded-2xl shrink-0">
              {(
                [
                  { id: 'all', label: 'সব' },
                  { id: 'DUE', label: 'চলমান বিনিয়োগ' },
                  { id: 'Paid', label: 'ক্লোজ বিনিয়োগ' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap ${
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

          {/* Investment Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredInvestments.map((inv) => {
              const due = Math.max(0, inv.amount - inv.returnedAmount);
              const isPaid = inv.status === 'Paid';
              const projectType = getProjectType(inv);
              const meta = PROJECT_TYPE_META[projectType];
              const ProjectIcon = meta.icon;
              const profitInfo = profitByInvestmentId[inv.recordId] || {
                total: 0,
                count: 0,
                items: [],
              };
              const docCount = (docsByInvestmentId[inv.recordId] || []).length;

              return (
                <div
                  key={inv.recordId}
                  role="button"
                  tabIndex={0}
                  onClick={() => openInvestmentDetail(inv)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openInvestmentDetail(inv);
                    }
                  }}
                  className="vs-glossy-card rounded-2xl p-4 sm:p-5 space-y-3.5 text-left cursor-pointer hover:border-emerald-300/80 transition-all focus:outline-none focus:ring-2 focus:ring-emerald-700"
                >
                  {/* Top Row: Project Icon + Title + Status */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${meta.badgeBg} ${meta.badgeText}`}
                      >
                        <ProjectIcon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base font-bold text-slate-950 truncate">
                            {inv.title}
                          </h3>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span className="font-medium text-slate-700">{meta.shortLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDateBn(inv.date)}</span>
                          {docCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-0.5 text-sky-800 font-medium">
                                <Paperclip className="w-3 h-3" /> {toBanglaDigits(docCount)} দলিল
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-xs font-bold inline-flex items-center gap-1 shrink-0 ${
                        isPaid ? 'text-emerald-800' : 'text-amber-800'
                      }`}
                    >
                      {isPaid ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" /> ক্লোজ বিনিয়োগ
                        </>
                      ) : (
                        <>
                          <Clock className="w-4 h-4" /> চলমান বিনিয়োগ
                        </>
                      )}
                    </span>
                  </div>

                  {/* Quick Land / Party Hint if present */}
                  {(inv.partyName || inv.locationAddress || inv.landArea || inv.dagNumber) && (
                    <div className="rounded-xl bg-slate-50/80 border border-slate-200/70 px-3 py-2 text-xs text-slate-700 flex flex-wrap items-center gap-x-3 gap-y-1">
                      {inv.partyName && (
                        <span>
                          মালিক: <strong className="text-slate-900">{inv.partyName}</strong>
                        </span>
                      )}
                      {inv.landArea && (
                        <span>
                          জমি: <strong className="text-slate-900">{inv.landArea}</strong>
                        </span>
                      )}
                      {inv.dagNumber && (
                        <span className="font-mono-num">
                          দাগ: <strong className="text-slate-900">{inv.dagNumber}</strong>
                        </span>
                      )}
                      {inv.locationAddress && !inv.landArea && (
                        <span className="truncate">{inv.locationAddress}</span>
                      )}
                    </div>
                  )}

                  {/* Financial Metrics Row: Invested + Profit + Due/Returned */}
                  <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-200/60">
                    <div>
                      <p className="text-[11px] text-slate-500">বিনিয়োগ</p>
                      <p className="text-sm sm:text-base font-bold text-slate-950 font-mono-num">
                        {formatTaka(inv.amount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">আমাদের লাভ</p>
                      <p className="text-sm sm:text-base font-bold text-emerald-800 font-mono-num inline-flex items-center gap-1">
                        <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                        <span>{formatTaka(profitInfo.total)}</span>
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-slate-500">
                        {isPaid ? 'ক্লোজ (ফেরত)' : 'চলমান বাকি'}
                      </p>
                      <p
                        className={`text-sm sm:text-base font-bold font-mono-num ${
                          isPaid ? 'text-emerald-900' : 'text-amber-800'
                        }`}
                      >
                        {formatTaka(isPaid ? inv.returnedAmount : due)}
                      </p>
                    </div>
                  </div>

                  {/* Footer CTA */}
                  <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                    <span className="text-slate-500 truncate">
                      {profitInfo.count > 0
                        ? `${toBanglaDigits(profitInfo.count)} কিস্তিতে লাভ এসেছে`
                        : inv.notes || 'বিস্তারিত দেখতে ক্লিক করুন'}
                    </span>
                    <span className="text-emerald-900 font-semibold inline-flex items-center gap-1 shrink-0">
                      <span>বিস্তারিত ও প্রমাণাদি</span>
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {filteredInvestments.length === 0 && (
            <div className="vs-glossy-card rounded-2xl py-12 text-center text-sm text-slate-500">
              কোনো বিনিয়োগ রেকর্ড পাওয়া যায়নি।
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Profit & Expense */}
      {subTab === 'profit_expense' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Profits */}
          <div className="vs-glossy-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">লাভ / আয় খতিয়ান</h2>
              <span className="text-sm font-bold text-emerald-900 font-mono-num">
                {formatTaka(activeProfits.reduce((s, t) => s + t.amount, 0))}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              তারিখ, টাইটেল, কার মাধ্যমে টাকা রিসিভ হয়েছে এবং রিমার্কস যেকোনো সময় এডিট করা যাবে।
            </p>

            <div className="divide-y divide-slate-100">
              {transactions
                .filter((t) => t.type === 'profit')
                .map((tx) => {
                  const linkedInv = investments.find((i) => i.recordId === tx.investmentId);
                  return (
                    <div key={tx.recordId} className="py-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <p
                            className={`text-sm font-semibold ${
                              tx.status === 'cancelled'
                                ? 'line-through text-slate-400'
                                : 'text-slate-900'
                            }`}
                          >
                            {tx.title}
                          </p>
                          <p className="text-xs text-slate-500">
                            {linkedInv ? `প্রকল্প: ${linkedInv.title} · ` : ''}
                            তারিখ:{' '}
                            <span
                              className={
                                tx.receiveDate ? 'text-slate-800 font-medium' : 'text-amber-800'
                              }
                            >
                              {tx.receiveDate
                                ? formatDateBn(tx.receiveDate)
                                : 'খালি (তারিখ দেওয়া হয়নি)'}
                            </span>
                          </p>
                          {tx.handledBy && (
                            <p className="text-xs text-emerald-900 font-medium">
                              রিসিভ করেছেন: {tx.handledBy}
                            </p>
                          )}
                          {tx.notes && (
                            <p className="text-xs text-slate-600">
                              রিমার্কস: {tx.notes}
                            </p>
                          )}
                        </div>
                        <span
                          className={`text-sm font-bold font-mono-num shrink-0 ${
                            tx.status === 'cancelled'
                              ? 'line-through text-slate-400'
                              : 'text-emerald-900'
                          }`}
                        >
                          {formatTaka(tx.amount)}
                        </span>
                      </div>

                      {canManageLedger && tx.status === 'active' && (
                        <div className="flex items-center gap-3 text-xs pt-0.5">
                          <button
                            type="button"
                            onClick={() => openTxEditModal(tx)}
                            className="vs-glossy-option min-h-[32px] px-2.5 rounded-lg text-emerald-950 font-semibold inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>এডিট</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestCancelTransaction(tx)}
                            className="vs-glossy-option min-h-[32px] px-2.5 rounded-lg text-rose-700 font-semibold"
                          >
                            বাতিল করুন
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              {transactions.filter((t) => t.type === 'profit').length === 0 && (
                <p className="py-6 text-center text-xs text-slate-500">
                  এখনো কোনো লাভ / আয় এন্ট্রি নেই।
                </p>
              )}
            </div>
          </div>

          {/* Expenses */}
          <div className="vs-glossy-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">ব্যয়ের খতিয়ান</h2>
              <span className="text-sm font-bold text-slate-900 font-mono-num">
                {formatTaka(activeExpenses.reduce((s, t) => s + t.amount, 0))}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              তারিখ খালি রেখে অথবা পরিবর্তন করে কার মাধ্যমে ব্যয় হয়েছে ও রিমার্কস এডিট করা যাবে।
            </p>

            <div className="divide-y divide-slate-100">
              {transactions
                .filter((t) => t.type === 'expense')
                .map((tx) => (
                  <div key={tx.recordId} className="py-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <p
                          className={`text-sm font-semibold ${
                            tx.status === 'cancelled'
                              ? 'line-through text-slate-400'
                              : 'text-slate-900'
                          }`}
                        >
                          {tx.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          তারিখ:{' '}
                          <span
                            className={
                              tx.receiveDate ? 'text-slate-800 font-medium' : 'text-amber-800'
                            }
                          >
                            {tx.receiveDate
                              ? formatDateBn(tx.receiveDate)
                              : 'খালি (তারিখ দেওয়া হয়নি)'}
                          </span>
                        </p>
                        {tx.handledBy && (
                          <p className="text-xs text-sky-900 font-medium">
                            ব্যয় করেছেন: {tx.handledBy}
                          </p>
                        )}
                        {tx.notes && (
                          <p className="text-xs text-slate-600">
                            রিমার্কস: {tx.notes}
                          </p>
                        )}
                      </div>
                      <p
                        className={`text-sm font-bold font-mono-num shrink-0 ${
                          tx.status === 'cancelled'
                            ? 'line-through text-slate-400'
                            : 'text-slate-900'
                        }`}
                      >
                        {formatTaka(tx.amount)}
                      </p>
                    </div>

                    {canManageLedger && tx.status === 'active' && (
                      <div className="flex items-center gap-3 text-xs pt-0.5">
                        <button
                          type="button"
                          onClick={() => openTxEditModal(tx)}
                          className="vs-glossy-option min-h-[32px] px-2.5 rounded-lg text-emerald-950 font-semibold inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>এডিট</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestCancelTransaction(tx)}
                          className="vs-glossy-option min-h-[32px] px-2.5 rounded-lg text-rose-700 font-semibold"
                        >
                          বাতিল করুন
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              {transactions.filter((t) => t.type === 'expense').length === 0 && (
                <p className="py-6 text-center text-xs text-slate-500">
                  এখনো কোনো ব্যয় এন্ট্রি নেই।
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Society Documents (দলিল) */}
      {subTab === 'documents' && canManageLedger && (
        <div className="vs-glossy-card rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">সমিতির দলিল ও কাগজপত্র</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ছবি, PDF, Word, Excel অথবা Google Drive লিংক সংরক্ষণ করুন (দলিলের তথ্য Google Sheet-এ পাঠানো হয় না)।
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {documents.map((docItem) => (
              <div
                key={docItem.recordId}
                className="py-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  {docItem.url.startsWith('data:image/') ? (
                    <img
                      src={docItem.url}
                      alt={docItem.title}
                      className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {docItem.title}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      ধরন: {docItem.category.toUpperCase()}
                      {docItem.fileName ? ` · ${docItem.fileName}` : ''}
                      {docItem.notes ? ` · ${docItem.notes}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {docItem.url && docItem.url.startsWith('data:image/') ? (
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(docItem)}
                      className="vs-glossy-option min-h-[38px] px-3 rounded-xl text-xs font-semibold text-emerald-900 flex items-center gap-1 whitespace-nowrap"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>দেখুন</span>
                    </button>
                  ) : docItem.url ? (
                    <a
                      href={docItem.url}
                      target="_blank"
                      rel="noreferrer"
                      className="vs-glossy-option min-h-[38px] px-3 rounded-xl text-xs font-semibold text-emerald-900 flex items-center gap-1 whitespace-nowrap"
                    >
                      <span>দেখুন</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onRequestDeleteDocument(docItem)}
                    aria-label="দলিল মুছুন"
                    className="vs-glossy-option min-w-[38px] min-h-[38px] rounded-xl text-rose-700 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}

            {documents.length === 0 && (
              <p className="py-8 text-center text-xs text-slate-500">
                এখনো কোনো দলিল বা লিংক যোগ করা হয়নি।
              </p>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Investment Full Detail, Edit & Attachments */}
      {selectedInv && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="vs-glossy-card w-full sm:max-w-2xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            {(() => {
              const pType = getProjectType(selectedInv);
              const meta = PROJECT_TYPE_META[pType];
              const Icon = meta.icon;
              return (
                <div className="p-5 border-b border-slate-200/70 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${meta.badgeBg} ${meta.badgeText}`}
                    >
                      <Icon className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg font-bold text-slate-950 truncate">
                          {selectedInv.title}
                        </h3>
                        <span
                          className={`text-xs font-bold inline-flex items-center gap-1 ${
                            selectedInv.status === 'Paid'
                              ? 'text-emerald-800'
                              : 'text-amber-800'
                          }`}
                        >
                          {selectedInv.status === 'Paid' ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" /> ক্লোজ বিনিয়োগ
                            </>
                          ) : (
                            <>
                              <Clock className="w-3.5 h-3.5" /> চলমান বিনিয়োগ
                            </>
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {meta.label} · তারিখ: {formatDateBn(selectedInv.date)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {canManageLedger && (
                      <button
                        type="button"
                        onClick={() => setDetailEditMode((prev) => !prev)}
                        className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
                          detailEditMode
                            ? 'vs-glossy-dark'
                            : 'vs-glossy-option text-emerald-950'
                        }`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{detailEditMode ? 'এডিট বাতিল' : 'নাম ও তথ্য এডিট'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedInvId(null)}
                      aria-label="বন্ধ করুন"
                      className="vs-glossy-option min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-600"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Modal Scrollable Body */}
            <div className="p-5 overflow-y-auto space-y-5">
              {/* Role info note for normal members */}
              {!canManageLedger && (
                <div className="rounded-xl bg-slate-100/90 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>
                    বিনিয়োগের নাম, জমির তথ্য বা দলিল শুধুমাত্র <strong>Super Admin</strong>,{' '}
                    <strong>Admin</strong> ও <strong>অ্যাকাউন্টস</strong> পরিবর্তন করতে পারবেন।
                  </span>
                </div>
              )}

              {/* Financial Strip */}
              {(() => {
                const due = Math.max(0, selectedInv.amount - selectedInv.returnedAmount);
                const profitInfo = profitByInvestmentId[selectedInv.recordId] || {
                  total: 0,
                  count: 0,
                  items: [],
                };
                return (
                  <div className="rounded-2xl border border-slate-200/80 bg-slate-50/90 p-4 space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <p className="text-[11px] text-slate-500">বিনিয়োগের পরিমাণ</p>
                        <p className="text-base font-extrabold text-slate-950 font-mono-num">
                          {formatTaka(selectedInv.amount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">এই প্রকল্পে মোট লাভ</p>
                        <p className="text-base font-extrabold text-emerald-800 font-mono-num">
                          {formatTaka(profitInfo.total)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">আসল ফেরত (ক্লোজ)</p>
                        <p className="text-base font-bold text-slate-900 font-mono-num">
                          {formatTaka(selectedInv.returnedAmount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">চলমান বাকি</p>
                        <p className="text-base font-bold text-amber-800 font-mono-num">
                          {formatTaka(due)}
                        </p>
                      </div>
                    </div>

                    {canManageLedger && !detailEditMode && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70">
                        {selectedInv.status !== 'Paid' ? (
                          <button
                            type="button"
                            onClick={() => onRequestMarkInvestmentReturned(selectedInv)}
                            className="vs-glossy-option min-h-[38px] px-3 rounded-xl text-xs font-semibold text-emerald-900"
                          >
                            ক্লোজ বিনিয়োগ করুন
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onRequestMarkInvestmentUnpaid(selectedInv)}
                            className="vs-glossy-option min-h-[38px] px-3 rounded-xl text-xs font-semibold text-amber-800"
                          >
                            চলমান বিনিয়োগে ফিরিয়ে নিন
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setTxType('profit');
                            setTxInvId(selectedInv.recordId);
                            setTxTitle(`${selectedInv.title} লাভ`);
                            setSelectedInvId(null);
                            setShowTxModal(true);
                          }}
                          className="vs-glossy-option-active min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>এই বিনিয়োগের লাভ যোগ করুন</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Edit Form (Super Admin & Accounts only) OR View Mode */}
              {detailEditMode && canManageLedger ? (
                <form onSubmit={handleSaveDetailEdit} className="space-y-4">
                  <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 space-y-3">
                    <h4 className="text-xs font-bold text-emerald-950 uppercase tracking-wide">
                      প্রকল্পের নাম, ধরন ও মূল তথ্য
                    </h4>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        বিনিয়োগের টাইটেল নাম *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={140}
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="বিনিয়োগ / প্রকল্পের নাম লিখুন"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-950"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        প্রজেক্টের ধরন ও আইকন
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {PROJECT_TYPES.map((pt) => {
                          const ptMeta = PROJECT_TYPE_META[pt];
                          const PtIcon = ptMeta.icon;
                          const active = editProjectType === pt;
                          return (
                            <button
                              key={pt}
                              type="button"
                              onClick={() => setEditProjectType(pt)}
                              className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                                active
                                  ? 'vs-glossy-option-active'
                                  : 'vs-glossy-option text-slate-700'
                              }`}
                            >
                              <PtIcon className="w-4 h-4 shrink-0" />
                              <span className="truncate">{ptMeta.shortLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          বিনিয়োগের তারিখ *
                        </label>
                        <input
                          type="date"
                          required
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          বিনিয়োগের পরিমাণ (টাকা) *
                        </label>
                        <input
                          type="number"
                          required
                          min={1}
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-mono-num"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Location / Land / Party Details */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <h4 className="text-xs font-bold text-slate-900">
                      বিনিয়োগের পূর্ণ বিবরণ (জমি / মালিক / সাক্ষী)
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          কার জমি / মালিকের নাম
                        </label>
                        <input
                          type="text"
                          maxLength={140}
                          value={editPartyName}
                          onChange={(e) => setEditPartyName(e.target.value)}
                          placeholder="যেমন: আলহাজ্ব করিম মিয়া"
                          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          মালিকের মোবাইল নাম্বার
                        </label>
                        <input
                          type="tel"
                          maxLength={32}
                          value={editPartyPhone}
                          onChange={(e) => setEditPartyPhone(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-mono-num"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        ঠিকানা / এলাকা / মৌজা
                      </label>
                      <input
                        type="text"
                        maxLength={240}
                        value={editLocationAddress}
                        onChange={(e) => setEditLocationAddress(e.target.value)}
                        placeholder="গ্রাম, মৌজা, থানা, জেলা"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          কতটুকু জমি / প্রকল্পের পরিধি
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={editLandArea}
                          onChange={(e) => setEditLandArea(e.target.value)}
                          placeholder="যেমন: ১০ শতাংশ / ১ বিঘা"
                          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          দাগ নাম্বার / খতিয়ান
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={editDagNumber}
                          onChange={(e) => setEditDagNumber(e.target.value)}
                          placeholder="যেমন: দাগ ৪৫২, খতিয়ান ১২১"
                          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-mono-num"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        সাক্ষীগণ
                      </label>
                      <input
                        type="text"
                        maxLength={300}
                        value={editWitnesses}
                        onChange={(e) => setEditWitnesses(e.target.value)}
                        placeholder="সাক্ষীদের নাম ও পরিচিতি"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        জমির প্রকৃত মালিকানা ও সন্তান / ওয়ারিশ তথ্য
                      </label>
                      <textarea
                        rows={2}
                        maxLength={500}
                        value={editOwnershipDetails}
                        onChange={(e) => setEditOwnershipDetails(e.target.value)}
                        placeholder="মূল মালিকানা, ওয়ারিশ বা সন্তানদের নাম ও সম্মতি সংক্রান্ত তথ্য"
                        className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        রিমার্কস / শর্তাবলি
                      </label>
                      <textarea
                        rows={2}
                        maxLength={800}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        placeholder="গুরুত্বপূর্ণ শর্ত বা অতিরিক্ত মন্তব্য"
                        className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailEditMode(false)}
                      className="vs-glossy-option min-h-[44px] px-4 rounded-xl text-xs font-semibold text-slate-700"
                    >
                      বাতিল
                    </button>
                    <button
                      type="submit"
                      disabled={savingDetailEdit}
                      className="vs-glossy-option-active min-h-[44px] px-5 rounded-xl text-xs font-semibold"
                    >
                      {savingDetailEdit ? 'সেভ হচ্ছে...' : 'পরিবর্তন সেভ করুন'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  {/* View Mode: Project / Land Details */}
                  <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 space-y-3">
                    <h4 className="text-sm font-bold text-slate-900">
                      বিনিয়োগ কোথায় ও কীভাবে করা হয়েছে (বিস্তারিত)
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="flex items-start gap-2">
                        <Users className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-slate-500">জমির মালিক / প্রজেক্ট পার্টনার</p>
                          <p className="font-semibold text-slate-900">
                            {selectedInv.partyName || 'এখনো যোগ করা হয়নি'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-2">
                        <Phone className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-slate-500">মালিকের মোবাইল নাম্বার</p>
                          {selectedInv.partyPhone ? (
                            <a
                              href={`tel:${selectedInv.partyPhone}`}
                              className="font-semibold text-emerald-900 font-mono-num hover:underline"
                            >
                              {selectedInv.partyPhone}
                            </a>
                          ) : (
                            <p className="font-medium text-slate-500">এখনো যোগ করা হয়নি</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-start gap-2 sm:col-span-2">
                        <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-slate-500">ঠিকানা / অবস্থান / মৌজা</p>
                          <p className="font-semibold text-slate-900">
                            {selectedInv.locationAddress || 'এখনো যোগ করা হয়নি'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-2">
                        <Ruler className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-slate-500">কতটুকু জমি / পরিধি</p>
                          <p className="font-semibold text-slate-900">
                            {selectedInv.landArea || 'উল্লেখ নেই'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-2">
                        <Hash className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-slate-500">দাগ নাম্বার / খতিয়ান</p>
                          <p className="font-semibold text-slate-900 font-mono-num">
                            {selectedInv.dagNumber || 'উল্লেখ নেই'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-2 sm:col-span-2">
                        <Users className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-slate-500">সাক্ষীগণ</p>
                          <p className="font-semibold text-slate-900">
                            {selectedInv.witnesses || 'উল্লেখ নেই'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-2 sm:col-span-2">
                        <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-slate-500">প্রকৃত মালিকানা ও সন্তান / ওয়ারিশ তথ্য</p>
                          <p className="font-semibold text-slate-900 whitespace-pre-wrap">
                            {selectedInv.ownershipDetails || 'উল্লেখ নেই'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-2 sm:col-span-2 pt-2 border-t border-slate-100">
                        <FileText className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-slate-500">রিমার্কস / মন্তব্য</p>
                          <p className="font-medium text-slate-800 whitespace-pre-wrap">
                            {selectedInv.notes || 'কোনো রিমার্কস নেই'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Profit Installments linked to this Investment */}
                  {(() => {
                    const profitInfo = profitByInvestmentId[selectedInv.recordId];
                    return (
                      <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-bold text-slate-900">
                            এই বিনিয়োগ থেকে প্রাপ্ত লাভের ইতিহাস
                          </h4>
                          <span className="text-xs font-bold text-emerald-900 font-mono-num">
                            মোট: {formatTaka(profitInfo?.total || 0)}
                          </span>
                        </div>
                        {profitInfo && profitInfo.items.length > 0 ? (
                          <div className="divide-y divide-slate-100">
                            {profitInfo.items.map((tx) => (
                              <div
                                key={tx.recordId}
                                className="py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900">{tx.title}</p>
                                  <p className="text-slate-500">
                                    তারিখ:{' '}
                                    {tx.receiveDate ? formatDateBn(tx.receiveDate) : 'খালি (তারিখ দেওয়া হয়নি)'}
                                    {tx.handledBy ? ` · রিসিভ: ${tx.handledBy}` : ''}
                                  </p>
                                  {tx.notes && (
                                    <p className="text-slate-500 truncate">রিমার্কস: {tx.notes}</p>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="font-bold text-emerald-800 font-mono-num">
                                    +{formatTaka(tx.amount)}
                                  </span>
                                  {canManageLedger && (
                                    <button
                                      type="button"
                                      onClick={() => openTxEditModal(tx)}
                                      aria-label="লাভ এডিট করুন"
                                      className="vs-glossy-option min-h-[28px] px-2 rounded-lg text-[11px] font-semibold text-emerald-900 inline-flex items-center gap-1"
                                    >
                                      <Pencil className="w-3 h-3" />
                                      <span>এডিট</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500">
                            এখনো এই প্রকল্প থেকে কোনো লাভের কিস্তি যুক্ত হয়নি।
                          </p>
                        )}
                      </div>
                    );
                  })()}

                  {/* Attachments / Deed Proofs Section */}
                  {(() => {
                    const invDocs = docsByInvestmentId[selectedInv.recordId] || [];
                    return (
                      <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                              <Paperclip className="w-4 h-4 text-emerald-800" />
                              <span>দলিল ও প্রমাণাদি ({toBanglaDigits(invDocs.length)} টি)</span>
                            </h4>
                            <p className="text-[11px] text-slate-500">
                              জমির দলিল, চুক্তিপত্রের ছবি, PDF বা Drive লিংক সংযুক্ত করুন।
                            </p>
                          </div>
                          {canManageLedger && (
                            <button
                              type="button"
                              onClick={() => setShowInlineAttach((prev) => !prev)}
                              className="vs-glossy-option-active min-h-[36px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{showInlineAttach ? 'বন্ধ করুন' : 'দলিল যুক্ত করুন'}</span>
                            </button>
                          )}
                        </div>

                        {showInlineAttach && canManageLedger && (
                          <form
                            onSubmit={handleSaveInlineAttachment}
                            className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5"
                          >
                            <label className="vs-glossy-option w-full min-h-[40px] px-3 rounded-xl text-xs font-semibold text-slate-800 flex items-center justify-center gap-2 cursor-pointer">
                              <Upload className="w-4 h-4 text-emerald-800" />
                              <span>
                                {attFileName
                                  ? `নির্বাচিত: ${attFileName}`
                                  : 'ডিভাইস থেকে দলিলের ছবি / ফাইল বেছে নিন'}
                              </span>
                              <input
                                type="file"
                                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv"
                                onChange={handleInlineAttachmentFilePick}
                                className="hidden"
                              />
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                required
                                value={attTitle}
                                onChange={(e) => setAttTitle(e.target.value)}
                                placeholder="দলিল / প্রমাণাদির শিরোনাম *"
                                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                              />
                              <select
                                value={attCategory}
                                onChange={(e) => setAttCategory(e.target.value as DocumentCategory)}
                                className="vs-glossy-select min-h-[40px] px-3 rounded-xl text-xs"
                              >
                                <option value="image">দলিলের ছবি (Image)</option>
                                <option value="pdf">PDF দলিল</option>
                                <option value="word">Word ডকুমেন্ট</option>
                                <option value="excel">Excel শিট</option>
                                <option value="link">Google Drive / লিংক</option>
                              </select>
                            </div>
                            <input
                              type="text"
                              value={attUrl.startsWith('data:image/') ? '' : attUrl}
                              onChange={(e) => setAttUrl(e.target.value)}
                              placeholder={
                                attUrl.startsWith('data:image/')
                                  ? 'দলিলের ছবি কম্প্রেস করে সংযুক্ত হয়েছে (বদলাতে লিংক দিন)'
                                  : 'Google Drive / ডকুমেন্ট লিংক (URL)'
                              }
                              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                            />
                            <input
                              type="text"
                              value={attNotes}
                              onChange={(e) => setAttNotes(e.target.value)}
                              placeholder="মন্তব্য (ঐচ্ছিক)"
                              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                            />
                            {attError && <p className="text-xs text-rose-700">{attError}</p>}
                            <button
                              type="submit"
                              disabled={attBusy}
                              className="vs-glossy-dark w-full min-h-[40px] rounded-xl text-xs font-semibold"
                            >
                              {attBusy ? 'সেভ হচ্ছে...' : 'প্রমাণাদি সংরক্ষণ করুন'}
                            </button>
                          </form>
                        )}

                        {invDocs.length > 0 ? (
                          <div className="space-y-2">
                            {invDocs.map((docItem) => (
                              <div
                                key={docItem.recordId}
                                className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {docItem.url.startsWith('data:image/') ? (
                                    <img
                                      src={docItem.url}
                                      alt={docItem.title}
                                      className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0 cursor-pointer"
                                      onClick={() => setPreviewDoc(docItem)}
                                    />
                                  ) : (
                                    <div className="w-11 h-11 rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                                      <FileText className="w-4 h-4" />
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-900 truncate">
                                      {docItem.title}
                                    </p>
                                    <p className="text-[11px] text-slate-500 truncate">
                                      {docItem.category.toUpperCase()}
                                      {docItem.fileName ? ` · ${docItem.fileName}` : ''}
                                      {docItem.notes ? ` · ${docItem.notes}` : ''}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {docItem.url && docItem.url.startsWith('data:image/') ? (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewDoc(docItem)}
                                      className="vs-glossy-option min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold text-emerald-900"
                                    >
                                      ছবি দেখুন
                                    </button>
                                  ) : docItem.url ? (
                                    <a
                                      href={docItem.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="vs-glossy-option min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold text-emerald-900 inline-flex items-center gap-1"
                                    >
                                      <span>খুলুন</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  ) : null}
                                  {canManageLedger && (
                                    <button
                                      type="button"
                                      onClick={() => onRequestDeleteDocument(docItem)}
                                      aria-label="প্রমাণাদি মুছুন"
                                      className="vs-glossy-option min-w-[34px] min-h-[34px] rounded-lg text-rose-700 flex items-center justify-center"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500">
                            এখনো কোনো দলিল বা প্রমাণাদি সংযুক্ত করা হয়নি।
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Preview for Image Documents */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="vs-glossy-card max-w-2xl w-full rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200/70 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-950 truncate">{previewDoc.title}</p>
                {previewDoc.notes && (
                  <p className="text-xs text-slate-500 truncate">{previewDoc.notes}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="বন্ধ করুন"
                className="vs-glossy-option min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-900 flex items-center justify-center">
              <img
                src={previewDoc.url}
                alt={previewDoc.title}
                className="max-h-[75dvh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal: New Investment */}
      {showInvModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4">
          <div className="vs-glossy-card w-full sm:max-w-lg max-h-[90dvh] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="p-5 border-b border-slate-200/70 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">নতুন বিনিয়োগ যোগ করুন</h3>
              <button
                type="button"
                onClick={() => setShowInvModal(false)}
                aria-label="বন্ধ করুন"
                className="vs-glossy-option min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveInv} className="p-5 overflow-y-auto space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  প্রজেক্টের ধরন ও আইকন *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {PROJECT_TYPES.map((pt) => {
                    const ptMeta = PROJECT_TYPE_META[pt];
                    const PtIcon = ptMeta.icon;
                    return (
                      <button
                        key={pt}
                        type="button"
                        onClick={() => setInvProjectType(pt)}
                        className={`min-h-[40px] px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
                          invProjectType === pt
                            ? 'vs-glossy-option-active'
                            : 'vs-glossy-option text-slate-700'
                        }`}
                      >
                        <PtIcon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{ptMeta.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <input
                type="text"
                required
                maxLength={140}
                value={invTitle}
                onChange={(e) => setInvTitle(e.target.value)}
                placeholder="বিনিয়োগ / প্রকল্পের টাইটেল নাম *"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="date"
                  required
                  value={invDate}
                  onChange={(e) => setInvDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-mono-num"
                />
                <input
                  type="number"
                  required
                  min={1}
                  value={invAmount}
                  onChange={(e) => setInvAmount(e.target.value)}
                  placeholder="পরিমাণ (টাকা) *"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-mono-num"
                />
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-slate-800">
                  বিস্তারিত তথ্য (জমি / মালিক / সাক্ষী — ঐচ্ছিক)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    maxLength={140}
                    value={invPartyName}
                    onChange={(e) => setInvPartyName(e.target.value)}
                    placeholder="কার জমি / মালিকের নাম"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                  <input
                    type="tel"
                    maxLength={32}
                    value={invPartyPhone}
                    onChange={(e) => setInvPartyPhone(e.target.value)}
                    placeholder="মালিকের মোবাইল নাম্বার"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-num"
                  />
                </div>
                <input
                  type="text"
                  maxLength={240}
                  value={invLocationAddress}
                  onChange={(e) => setInvLocationAddress(e.target.value)}
                  placeholder="ঠিকানা / এলাকা / মৌজা"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    maxLength={120}
                    value={invLandArea}
                    onChange={(e) => setInvLandArea(e.target.value)}
                    placeholder="কতটুকু জমি (যেমন: ১০ শতক)"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                  <input
                    type="text"
                    maxLength={120}
                    value={invDagNumber}
                    onChange={(e) => setInvDagNumber(e.target.value)}
                    placeholder="দাগ নাম্বার / খতিয়ান"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-num"
                  />
                </div>
                <input
                  type="text"
                  maxLength={300}
                  value={invWitnesses}
                  onChange={(e) => setInvWitnesses(e.target.value)}
                  placeholder="সাক্ষীদের নাম"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                />
                <textarea
                  rows={2}
                  maxLength={500}
                  value={invOwnershipDetails}
                  onChange={(e) => setInvOwnershipDetails(e.target.value)}
                  placeholder="জমির প্রকৃত মালিকানা ও সন্তান / ওয়ারিশ তথ্য"
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>

              <input
                type="text"
                maxLength={800}
                value={invNotes}
                onChange={(e) => setInvNotes(e.target.value)}
                placeholder="রিমার্কস / শর্তাবলি"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm"
              />

              <button
                type="submit"
                disabled={savingInv}
                className="vs-glossy-option-active w-full min-h-[46px] rounded-xl text-sm font-semibold"
              >
                {savingInv ? 'সেভ হচ্ছে...' : 'বিনিয়োগ সেভ করুন'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Profit or Expense (Add) */}
      {showTxModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4">
          <div className="vs-glossy-card w-full sm:max-w-md max-h-[90dvh] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="p-5 border-b border-slate-200/70 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">লাভ বা ব্যয় যোগ করুন</h3>
              <button
                type="button"
                onClick={() => setShowTxModal(false)}
                aria-label="বন্ধ করুন"
                className="vs-glossy-option min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTx} className="p-5 overflow-y-auto space-y-3">
              <div className="vs-glossy-segment grid grid-cols-2 gap-2 p-1.5 rounded-2xl">
                {(['profit', 'expense'] as TransactionType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTxType(t)}
                    className={`min-h-[42px] rounded-xl text-xs font-semibold ${
                      txType === t ? 'vs-glossy-option-active' : 'vs-glossy-option text-slate-700'
                    }`}
                  >
                    {t === 'profit' ? 'লাভ / আয়' : 'ব্যয়'}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  টাইটেল *
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={txTitle}
                  onChange={(e) => setTxTitle(e.target.value)}
                  placeholder={txType === 'profit' ? 'যেমন: Arua ৩য় কিস্তি' : 'ব্যয়ের টাইটেল / বিবরণ'}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm"
                />
              </div>

              {txType === 'profit' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    সংশ্লিষ্ট বিনিয়োগ (ঐচ্ছিক)
                  </label>
                  <select
                    value={txInvId}
                    onChange={(e) => setTxInvId(e.target.value)}
                    className="vs-glossy-select w-full min-h-[44px] px-3.5 rounded-xl text-sm"
                  >
                    <option value="">-- সংশ্লিষ্ট বিনিয়োগ নির্বাচন করুন --</option>
                    {investments.map((i) => (
                      <option key={i.recordId} value={i.recordId}>
                        {i.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  পরিমাণ (টাকা) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  placeholder="যেমন: ১০০০০"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-mono-num"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    তারিখ (খালি রাখা যাবে)
                  </label>
                  {txDate && (
                    <button
                      type="button"
                      onClick={() => setTxDate('')}
                      className="text-[11px] font-semibold text-amber-800 hover:underline"
                    >
                      তারিখ খালি রাখুন
                    </button>
                  )}
                </div>
                <input
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {txType === 'profit'
                    ? 'কার মাধ্যমে টাকা অ্যাকাউন্টে রিসিভ হয়েছে'
                    : 'কার মাধ্যমে ব্যয় হয়েছে'}
                </label>
                <select
                  value={txHandledBySelect}
                  onChange={(e) => setTxHandledBySelect(e.target.value)}
                  className="vs-glossy-select w-full min-h-[44px] px-3.5 rounded-xl text-sm"
                >
                  <option value="">-- ড্রপডাউন থেকে নির্বাচন করুন (ঐচ্ছিক) --</option>
                  {members.map((m) => (
                    <option key={m.recordId} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                  <option value="__custom__">অন্যান্য (নিজে নাম লিখুন)</option>
                </select>
                {txHandledBySelect === '__custom__' && (
                  <input
                    type="text"
                    maxLength={140}
                    value={txHandledByCustom}
                    onChange={(e) => setTxHandledByCustom(e.target.value)}
                    placeholder="নাম লিখুন"
                    className="w-full min-h-[42px] px-3.5 mt-2 rounded-xl border border-slate-200 bg-white text-sm"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  রিমার্কস / মন্তব্য (ঐচ্ছিক)
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  placeholder="রিমার্কস লিখুন"
                  className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={savingTx}
                className="vs-glossy-option-active w-full min-h-[46px] rounded-xl text-sm font-semibold"
              >
                {savingTx ? 'সেভ হচ্ছে...' : 'এন্ট্রি সেভ করুন'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Profit or Expense */}
      {editingTx && (
        <div
          className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-slate-950/55 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="vs-glossy-card w-full sm:max-w-md max-h-[90dvh] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="p-5 border-b border-slate-200/70 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingTx.type === 'profit' ? 'লাভ / আয় এডিট করুন' : 'ব্যয় এডিট করুন'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                aria-label="বন্ধ করুন"
                className="vs-glossy-option min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditTx} className="p-5 overflow-y-auto space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  টাইটেল *
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={editTxTitle}
                  onChange={(e) => setEditTxTitle(e.target.value)}
                  placeholder={editingTx.type === 'profit' ? 'লাভের টাইটেল' : 'ব্যয়ের টাইটেল'}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm"
                />
              </div>

              {editingTx.type === 'profit' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    সংশ্লিষ্ট বিনিয়োগ (ঐচ্ছিক)
                  </label>
                  <select
                    value={editTxInvId}
                    onChange={(e) => setEditTxInvId(e.target.value)}
                    className="vs-glossy-select w-full min-h-[44px] px-3.5 rounded-xl text-sm"
                  >
                    <option value="">-- সংশ্লিষ্ট বিনিয়োগ নির্বাচন করুন --</option>
                    {investments.map((i) => (
                      <option key={i.recordId} value={i.recordId}>
                        {i.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  পরিমাণ (টাকা) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={editTxAmount}
                  onChange={(e) => setEditTxAmount(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-mono-num"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    তারিখ (খালি রাখা যাবে)
                  </label>
                  {editTxDate && (
                    <button
                      type="button"
                      onClick={() => setEditTxDate('')}
                      className="text-[11px] font-semibold text-amber-800 hover:underline"
                    >
                      তারিখ খালি করুন
                    </button>
                  )}
                </div>
                <input
                  type="date"
                  value={editTxDate}
                  onChange={(e) => setEditTxDate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {editingTx.type === 'profit'
                    ? 'কার মাধ্যমে টাকা অ্যাকাউন্টে রিসিভ হয়েছে'
                    : 'কার মাধ্যমে ব্যয় হয়েছে'}
                </label>
                <select
                  value={editTxHandledBySelect}
                  onChange={(e) => setEditTxHandledBySelect(e.target.value)}
                  className="vs-glossy-select w-full min-h-[44px] px-3.5 rounded-xl text-sm"
                >
                  <option value="">-- ড্রপডাউন থেকে নির্বাচন করুন (ঐচ্ছিক) --</option>
                  {members.map((m) => (
                    <option key={m.recordId} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                  <option value="__custom__">অন্যান্য (নিজে নাম লিখুন)</option>
                </select>
                {editTxHandledBySelect === '__custom__' && (
                  <input
                    type="text"
                    maxLength={140}
                    value={editTxHandledByCustom}
                    onChange={(e) => setEditTxHandledByCustom(e.target.value)}
                    placeholder="নাম লিখুন"
                    className="w-full min-h-[42px] px-3.5 mt-2 rounded-xl border border-slate-200 bg-white text-sm"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  রিমার্কস / মন্তব্য (ঐচ্ছিক)
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={editTxNotes}
                  onChange={(e) => setEditTxNotes(e.target.value)}
                  placeholder="রিমার্কস লিখুন"
                  className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingTx(null)}
                  className="vs-glossy-option min-h-[44px] px-4 rounded-xl text-xs font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingEditTx}
                  className="vs-glossy-option-active min-h-[44px] px-5 rounded-xl text-xs font-semibold"
                >
                  {savingEditTx ? 'আপডেট হচ্ছে...' : 'পরিবর্তন সেভ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Document */}
      {showDocModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4">
          <div className="vs-glossy-card w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">দলিল / লিংক যোগ করুন</h3>
              <button
                type="button"
                onClick={() => setShowDocModal(false)}
                aria-label="বন্ধ করুন"
                className="vs-glossy-option min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveDoc} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ফাইল নির্বাচন (ছবি, PDF, Word, Excel)
                </label>
                <input
                  type="file"
                  accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv"
                  onChange={handleLocalFilePick}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-slate-200 file:text-xs file:font-semibold file:bg-white file:text-slate-800"
                />
              </div>
              <input
                type="text"
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="দলিলের শিরোনাম *"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm"
              />
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
                className="vs-glossy-select w-full min-h-[44px] px-3.5 rounded-xl text-sm"
              >
                <option value="pdf">PDF</option>
                <option value="image">ছবি (Image)</option>
                <option value="word">Word ডকুমেন্ট</option>
                <option value="excel">Excel স্প্রেডশিট</option>
                <option value="link">ওয়েব / Drive লিংক</option>
              </select>
              <input
                type="text"
                value={docUrl.startsWith('data:image/') ? '' : docUrl}
                onChange={(e) => setDocUrl(e.target.value)}
                placeholder={
                  docUrl.startsWith('data:image/')
                    ? 'ছবি সংযুক্ত হয়েছে'
                    : 'Google Drive / দলিলের লিংক (URL)'
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={docRelatedType}
                  onChange={(e) => {
                    setDocRelatedType(e.target.value as DocumentRelation);
                    setDocRelatedId('');
                  }}
                  className="vs-glossy-select min-h-[44px] px-3 rounded-xl text-xs"
                >
                  <option value="general">সাধারণ</option>
                  <option value="member">সদস্য</option>
                  <option value="investment">বিনিয়োগ</option>
                </select>
                {docRelatedType === 'member' && (
                  <select
                    value={docRelatedId}
                    onChange={(e) => setDocRelatedId(e.target.value)}
                    className="vs-glossy-select min-h-[44px] px-3 rounded-xl text-xs"
                  >
                    <option value="">সদস্য বাছাই</option>
                    {members.map((m) => (
                      <option key={m.recordId} value={m.recordId}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                )}
                {docRelatedType === 'investment' && (
                  <select
                    value={docRelatedId}
                    onChange={(e) => setDocRelatedId(e.target.value)}
                    className="vs-glossy-select min-h-[44px] px-3 rounded-xl text-xs"
                  >
                    <option value="">বিনিয়োগ বাছাই</option>
                    {investments.map((i) => (
                      <option key={i.recordId} value={i.recordId}>
                        {i.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <input
                type="text"
                value={docNotes}
                onChange={(e) => setDocNotes(e.target.value)}
                placeholder="মন্তব্য"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm"
              />
              <button
                type="submit"
                disabled={savingDoc}
                className="vs-glossy-option-active w-full min-h-[46px] rounded-xl text-sm font-semibold"
              >
                {savingDoc ? 'সেভ হচ্ছে...' : 'দলিল সেভ করুন'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
