export enum ProcessingStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR',
}

export type ReviewStatus = 'UNREVIEWED' | 'APPROVED' | 'FLAGGED';

export type SaveStatus = 'SAVED' | 'SAVING' | 'ERROR' | 'IDLE' | 'CLOUD_SAVING' | 'CLOUD_SAVED' | 'CLOUD_ERROR';

export interface ReceiptData {
  id: string;
  originalFile: File;
  fileSignature: string; // Used for identifying exact file duplicates
  merchant: string;
  date: string;
  total: number;
  currency: string;
  category: string;
  status: ProcessingStatus;
  errorMessage?: string;
  isDuplicate?: boolean; // Flag for logical duplicates (same content)
  notes: string;
  reviewStatus: ReviewStatus;
}

export interface InvoiceSummary {
  subtotal: number;
  tax: number;
  total: number;
  currency: string;
  itemCount: number;
}

export interface CloudConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
}