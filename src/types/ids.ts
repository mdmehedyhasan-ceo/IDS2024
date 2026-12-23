export const SOCIETY_ID = 'ids_main';
export const SUPER_OWNER_EMAIL = 'mehedy.official@gmail.com';
export const SUPER_OWNER_EMAILS = [
  'mehedy.official@gmail.com',
  'md.mehedyy@gmail.com',
] as const;

export function isSuperOwnerEmail(email?: string | null): boolean {
  if (!email) return false;
  return (SUPER_OWNER_EMAILS as readonly string[]).includes(email.trim().toLowerCase());
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export type SyncStatus = 'synced' | 'pending' | 'failed';
export type PaymentMethod = 'bKash' | 'Nagad' | 'Bank' | 'Cash';
export type TransferType = '' | 'BEFTN' | 'NPSB';
export type ActiveStatus = 'active' | 'cancelled';
export type PaymentStatus = 'pending_approval' | 'active' | 'rejected' | 'cancelled';
export type InvestmentStatus = 'DUE' | 'Paid';
export type InvestmentProjectType =
  | 'land'
  | 'land_purchase'
  | 'business'
  | 'agriculture'
  | 'shop_property'
  | 'fishery_livestock'
  | 'other';
export type TransactionType = 'profit' | 'expense';
export type DocumentCategory = 'image' | 'pdf' | 'word' | 'excel' | 'link';
export type DocumentRelation = 'general' | 'member' | 'investment';

export type UserRole = 'owner' | 'admin' | 'accounts' | 'member';
export type AccountStatus = 'pending' | 'active' | 'suspended';

export interface LedgerSettings {
  societyId?: string;
  ownerUid: string;
  ownerName: string;
  spreadsheetId: string;
  spreadsheetTitle: string;
  pinHash: string;
  failedPinAttempts: number;
  lockedUntilMs: number;
  seeded: boolean;
  memberAllowedTabs?: MemberControllableTab[];
  notificationsEnabled?: boolean;
  dailyDueReminderHour?: number;
  lastDueReminderDate?: string;
  lastSyncedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SocietyUser {
  uid: string;
  societyId: string;
  email: string;
  username?: string;
  displayName: string;
  phone: string;
  fatherName?: string;
  presentAddress?: string;
  photoUrl: string;
  role: UserRole;
  accountStatus: AccountStatus;
  linkedMemberId: string;
  requestedMemberId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LoginDirectoryEntry {
  usernameKey: string;
  societyId: string;
  uid: string;
  authEmail: string;
  maskedEmail: string;
  maskedPhone: string;
  phoneHash: string;
  updatedAt?: unknown;
}

export interface PhoneResetEntry {
  phoneHash: string;
  societyId: string;
  uid: string;
  usernameKey: string;
  authEmail: string;
  maskedEmail: string;
  maskedPhone: string;
  updatedAt?: unknown;
}

export interface AccountLookupHint {
  usernameKey: string;
  maskedEmail: string;
  maskedPhone: string;
  hasPhone: boolean;
}

export interface RoleInvite {
  inviteId: string;
  societyId: string;
  email: string;
  role: UserRole;
  linkedMemberId: string;
  note: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OwnerProfile {
  recordId: string;
  ownerUid: string;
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Member {
  recordId: string;
  societyId?: string;
  ownerUid: string;
  name: string;
  phone: string;
  nid: string;
  address: string;
  photoUrl: string;
  entryFeePaid: boolean;
  entryFeeAmount: number;
  joinMonth: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Payment {
  recordId: string;
  societyId?: string;
  ownerUid: string;
  paymentId: string;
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
  status: PaymentStatus;
  submittedByUid?: string;
  submittedByName?: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  notes: string;
  syncStatus: SyncStatus;
  syncError: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Investment {
  recordId: string;
  societyId?: string;
  ownerUid: string;
  title: string;
  date: string;
  amount: number;
  projectType?: InvestmentProjectType;
  partyName?: string;
  partyPhone?: string;
  locationAddress?: string;
  landArea?: string;
  dagNumber?: string;
  witnesses?: string;
  ownershipDetails?: string;
  status: InvestmentStatus;
  returnedAmount: number;
  returnedDate: string;
  notes: string;
  syncStatus: SyncStatus;
  syncError: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IncomeExpense {
  recordId: string;
  societyId?: string;
  ownerUid: string;
  type: TransactionType;
  title: string;
  investmentId: string;
  amount: number;
  receiveDate: string;
  handledBy?: string;
  status: ActiveStatus;
  notes: string;
  syncStatus: SyncStatus;
  syncError: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SocietyDocument {
  recordId: string;
  societyId?: string;
  ownerUid: string;
  title: string;
  category: DocumentCategory;
  url: string;
  fileName: string;
  relatedType: DocumentRelation;
  relatedId: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SyncLogEntry {
  recordId: string;
  societyId?: string;
  ownerUid: string;
  action: string;
  targetTab: string;
  targetRecordId: string;
  status: 'success' | 'pending' | 'failed';
  message: string;
  createdAt?: unknown;
}

export interface SocietyKPIs {
  memberCount: number;
  totalEntryFees: number;
  totalMonthlyDeposits: number;
  totalCollection: number;
  totalInvested: number;
  returnedInvestment: number;
  activeInvestmentDue: number;
  totalProfit: number;
  totalExpense: number;
  totalFund?: number;
  cashInHand: number;
  currentMonthKey: string;
  currentMonthPaidCount: number;
  currentMonthDueCount: number;
  currentMonthRemainingAmount: number;
  pendingSyncCount: number;
  pendingApprovalCount: number;
}

export interface SocietyPublicSummary {
  societyId: string;
  memberCount: number;
  totalEntryFees: number;
  totalMonthlyDeposits: number;
  totalCollection: number;
  totalInvested: number;
  returnedInvestment: number;
  activeInvestmentDue: number;
  totalProfit: number;
  totalExpense: number;
  totalFund: number;
  cashInHand: number;
  currentMonthKey: string;
  currentMonthPaidCount: number;
  currentMonthDueCount: number;
  currentMonthRemainingAmount: number;
  monthlyTotalsJson: string;
  lateCountsByMemberJson?: string;
  updatedAt?: unknown;
}

export type MemberControllableTab =
  | 'dashboard'
  | 'payment'
  | 'members'
  | 'investments'
  | 'profile';

export const DEFAULT_MEMBER_TABS: MemberControllableTab[] = [
  'dashboard',
  'payment',
  'members',
  'investments',
  'profile',
];

export type NotificationType =
  | 'due_reminder'
  | 'payment_submitted'
  | 'payment_approved'
  | 'payment_rejected'
  | 'payment_cancelled'
  | 'member_request'
  | 'activity';

export interface SocietyNotification {
  recordId: string;
  societyId: string;
  type: NotificationType;
  title: string;
  message: string;
  targetRoles: UserRole[];
  targetUids: string[];
  targetMemberId: string;
  relatedPaymentId: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole | '';
  forMonth: string;
  reminderDateKey: string;
  readByUids: string[];
  createdAt?: unknown;
}

export type AppTab =
  | 'dashboard'
  | 'payment'
  | 'accounts_queue'
  | 'notifications'
  | 'members'
  | 'investments'
  | 'reports'
  | 'roles'
  | 'profile';
