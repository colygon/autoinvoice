import { initializeApp, FirebaseApp } from 'firebase/app';
import { getFirestore, doc, setDoc, getDoc, Firestore } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL, FirebaseStorage } from 'firebase/storage';
import { CloudConfig, ReceiptData } from '../types';

// --- CONFIGURATION ---
// The app automatically picks up config from Environment Variables.
const FIREBASE_CONFIG: CloudConfig = {
  apiKey: process.env.FIREBASE_API_KEY || "",
  authDomain: process.env.FIREBASE_AUTH_DOMAIN || "",
  projectId: process.env.FIREBASE_PROJECT_ID || "",
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || "",
  appId: process.env.FIREBASE_APP_ID || ""
};
// ---------------------

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;

export const firebaseService = {
  isConfigured: () => {
    // Check if essential keys are present in the environment
    return !!FIREBASE_CONFIG.apiKey && !!FIREBASE_CONFIG.projectId;
  },

  initialize: () => {
    try {
      if (!app && firebaseService.isConfigured()) {
        app = initializeApp(FIREBASE_CONFIG);
        db = getFirestore(app);
        storage = getStorage(app);
      }
      return !!app;
    } catch (error) {
      console.error("Firebase init error:", error);
      return false;
    }
  },

  isInitialized: () => !!app,

  saveSession: async (sessionId: string, receipts: ReceiptData[]) => {
    if (!firebaseService.isConfigured()) {
        throw new Error("FIREBASE_CONFIG_MISSING");
    }

    if (!app) {
       firebaseService.initialize();
    }
    
    if (!db || !storage) {
        throw new Error("Firebase services not initialized. Check your environment variables.");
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
          } catch (e) {
            console.error("Upload failed for file", receipt.originalFile.name, e);
            throw new Error(`Failed to upload ${receipt.originalFile.name}. Check your storage permissions.`);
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
    await setDoc(doc(db!, "invoices", sessionId), {
      updatedAt: new Date().toISOString(),
      receipts: serializedReceipts
    });

    return sessionId;
  },

  loadSession: async (sessionId: string): Promise<ReceiptData[]> => {
    if (!firebaseService.isConfigured()) {
        throw new Error("FIREBASE_CONFIG_MISSING");
    }

    if (!app) {
       firebaseService.initialize();
    }
    
    if (!db) {
         throw new Error("Firebase Firestore not initialized");
    }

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
  }
};