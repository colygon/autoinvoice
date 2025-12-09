import { ReceiptData } from '../types';

const DB_NAME = 'AutoInvoiceDB';
const STORE_NAME = 'invoices';
const DB_VERSION = 1;

/**
 * Opens (or creates) the IndexedDB database.
 */
const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = (event) => {
      console.error("IndexedDB error:", request.error);
      reject(request.error);
    };

    request.onsuccess = (event) => {
      resolve(request.result);
    };

    request.onupgradeneeded = (event) => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
  });
};

export interface InvoiceSession {
  id: string;
  receipts: ReceiptData[];
  updatedAt: number;
}

// Helpers for File <-> Base64 conversion for portable JSON storage
const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
  });
};

const base64ToFile = async (base64: string, filename: string, mimeType: string): Promise<File> => {
  const res = await fetch(base64);
  const blob = await res.blob();
  return new File([blob], filename, { type: mimeType });
};

export const storageService = {
  /**
   * Saves the current invoice session to IndexedDB.
   */
  saveSession: async (id: string, receipts: ReceiptData[]): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      
      const session: InvoiceSession = {
        id,
        receipts,
        updatedAt: Date.now(),
      };

      const request = store.put(session);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  },

  /**
   * Loads an invoice session by ID.
   */
  loadSession: async (id: string): Promise<InvoiceSession | null> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(id);

      request.onsuccess = () => {
        resolve(request.result || null);
      };
      request.onerror = () => reject(request.error);
    });
  },

  /**
   * Generates a new unique Invoice ID.
   */
  generateId: (): string => {
    return crypto.randomUUID();
  },

  /**
   * Exports the session to a JSON string containing all data and image content.
   */
  exportSessionToJson: async (receipts: ReceiptData[]): Promise<string> => {
    const serializableReceipts = await Promise.all(receipts.map(async (r) => ({
      ...r,
      originalFile: {
        name: r.originalFile.name,
        type: r.originalFile.type,
        data: await fileToBase64(r.originalFile)
      }
    })));
    return JSON.stringify(serializableReceipts);
  },

  /**
   * Imports a session from a JSON string, reconstructing File objects.
   */
  importSessionFromJson: async (jsonString: string): Promise<ReceiptData[]> => {
    const data = JSON.parse(jsonString);
    if (!Array.isArray(data)) throw new Error("Invalid session file format");
    
    return Promise.all(data.map(async (r: any) => ({
      ...r,
      originalFile: await base64ToFile(r.originalFile.data, r.originalFile.name, r.originalFile.type)
    })));
  }
};