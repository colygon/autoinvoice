import { initializeApp, FirebaseApp } from 'firebase/app';
import { getFirestore, doc, setDoc, getDoc, Firestore } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL, FirebaseStorage } from 'firebase/storage';
import { CloudConfig, ReceiptData } from '../types';

// --- CONFIGURATION ---
// Hardcoded configuration provided by user
const FIREBASE_CONFIG: CloudConfig = {
  apiKey: "AIzaSyDBIjz2fSzY1P2MG6wT4Iahv5AebfJNUwc",
  authDomain: "autoinvoice-a429d.firebaseapp.com",
  projectId: "autoinvoice-a429d",
  storageBucket: "autoinvoice-a429d.firebasestorage.app",
  messagingSenderId: "750872825688",
  appId: "1:750872825688:web:caac91a20be7a7307d5f2d",
  measurementId: "G-LB1HM4F03Y"
};
// ---------------------

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;

export const firebaseService = {
  isConfigured: () => {
    return true;
  },

  setConfig: (config: CloudConfig) => {
    Object.assign(FIREBASE_CONFIG, config);
    app = null;
    db = null;
    storage = null;
    return firebaseService.initialize();
  },

  getConfig: () => FIREBASE_CONFIG,

  initialize: () => {
    try {
      if (!app) {
        console.log("Initializing Firebase with config:", { ...FIREBASE_CONFIG, apiKey: '***' });
        app = initializeApp(FIREBASE_CONFIG);
        console.log("Firebase App initialized:", app.name);
        
        try {
            db = getFirestore(app);
            console.log("Firestore initialized successfully");
        } catch (e) {
            console.error("Failed to initialize Firestore:", e);
            throw e;
        }
        
        try {
            storage = getStorage(app);
            console.log("Storage initialized successfully");
        } catch (e) {
            console.error("Failed to initialize Storage:", e);
            throw e;
        }
      }
      return !!app;
    } catch (error) {
      console.error("Firebase init error:", error);
      return false;
    }
  },

  isInitialized: () => !!app,

  saveSession: async (sessionId: string, receipts: ReceiptData[]) => {
    if (!app) {
       firebaseService.initialize();
    }
    
    if (!db || !storage) {
        throw new Error("Services not initialized. Check console for errors.");
    }

    // 1. Upload all files first to get URLs
    const serializedReceipts = await Promise.all(receipts.map(async (receipt) => {
      // Check if we already have a cloud URL attached to this file object from a previous save
      let downloadUrl = (receipt.originalFile as any).url;

      if (!downloadUrl) {
          // If no URL, we need to upload.
          const fileRef = ref(storage!, `invoices/${sessionId}/${receipt.id}_${receipt.originalFile.name}`);
          try {
            const snapshot = await uploadBytes(fileRef, receipt.originalFile);
            downloadUrl = await getDownloadURL(snapshot.ref);

            // Mutate the file object in memory to attach the URL.
            // This prevents re-uploading the same file if the user saves again in the same session.
            Object.defineProperty(receipt.originalFile, 'url', {
                value: downloadUrl,
                writable: false,
                configurable: true
            });
          } catch (e: any) {
            console.error("Upload failed for file", receipt.originalFile.name, e);
            if (e.code === 'storage/unauthorized') {
                throw new Error("Storage Permission Denied. Go to Firebase Console -> Storage -> Rules and set 'allow read, write: if true;'");
            }
            throw new Error(`Upload failed: ${e.code || e.message}`);
          }
      }

      return {
        ...receipt,
        originalFile: {
          name: receipt.originalFile.name,
          type: receipt.originalFile.type,
          size: receipt.originalFile.size,
          url: downloadUrl
        }
      };
    }));

    // 2. Save metadata to Firestore
    try {
        await setDoc(doc(db!, "invoices", sessionId), {
          updatedAt: new Date().toISOString(),
          receipts: serializedReceipts
        });
    } catch (e: any) {
        console.error("Firestore save failed", e);
        if (e.code === 'permission-denied') {
            throw new Error("Database Permission Denied. Go to Firebase Console -> Firestore -> Rules and set 'allow read, write: if true;'");
        }
        throw new Error(`Database save failed: ${e.message}`);
    }

    return sessionId;
  },

  loadSession: async (sessionId: string): Promise<ReceiptData[]> => {
    if (!app) {
       firebaseService.initialize();
    }
    
    if (!db) {
         throw new Error("Firestore not initialized");
    }

    try {
        const docRef = doc(db!, "invoices", sessionId);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
        const data = docSnap.data();
        const storedReceipts = data.receipts || [];

        // Reconstruct File-like objects from URLs
        const reconstructedReceipts = await Promise.all(storedReceipts.map(async (r: any) => {
            try {
            // If for some reason url is missing, return a dummy file
            if (!r.originalFile?.url) {
                return { ...r, originalFile: new File([""], r.originalFile.name || "unknown") };
            }
            
            // Fetch the image data to make it behave like a local file
            const response = await fetch(r.originalFile.url);
            const blob = await response.blob();
            const file = new File([blob], r.originalFile.name, { type: r.originalFile.type });
            
            // Re-attach the URL so we don't re-upload it later
            Object.defineProperty(file, 'url', {
                value: r.originalFile.url,
                writable: false
            });
            
            return {
                ...r,
                originalFile: file
            };
            } catch (e) {
            console.error("Failed to download file", r.originalFile?.url, e);
            return {
                ...r,
                originalFile: new File(["error"], r.originalFile.name, { type: "text/plain" })
            };
            }
        }));

        return reconstructedReceipts;
        } else {
        throw new Error("Invoice not found in cloud");
        }
    } catch (e: any) {
        if (e.code === 'permission-denied' || e.code === 'unavailable') {
            throw new Error("Could not access cloud database. Check internet or Firebase Rules.");
        }
        throw e;
    }
  }
};