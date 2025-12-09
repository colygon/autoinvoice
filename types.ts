export enum ProcessingStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR',
}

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
}

export interface InvoiceSummary {
  subtotal: number;
  tax: number;
  total: number;
  currency: string;
  itemCount: number;
}