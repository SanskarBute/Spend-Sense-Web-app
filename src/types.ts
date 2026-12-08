export type AppMode = 'student' | 'enterprise' | 'startup';
export type MainTab = 'dashboard' | 'subscriptions' | 'backend';

export interface ApiLogEntry {
  method: string;
  path: string;
  status: number;
  ms: number;
  note: string;
}

export interface StudentStats {
  streakDays: number;
  streakPoints: number;
  totalSaved: number;
  budgetSpent: number;
  budgetLimit: number;
}

export interface StudentExpense {
  id: number;
  time: string;
  amount: number;
  category: string;
  rail: string;
  justification: string;
  emotion: string;
  therapistResponse: string;
}

export interface VaultItem {
  id: number;
  itemName: string;
  price: number;
  secondsLeft: number;
  lockedAt?: string;
}

export interface EnterpriseTransaction {
  time: string;
  employee: string;
  vendor: string;
  amount: number;
  reason: string;
  status: 'flagged' | 'approved';
}

export interface SubscriptionItem {
  id: string;
  name: string;
  price: number;
  renewal: string;
  alert: boolean;
  status: 'Active' | 'Cancelled';
}

export interface StartupChecklistItem {
  id: string;
  name: string;
  timeline: string;
  proofs?: string;
  done: boolean;
}
