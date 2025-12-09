import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ReceiptData, ProcessingStatus, ReviewStatus, SaveStatus, CloudConfig } from './types';
import { extractReceiptData } from './services/geminiService';
import { storageService } from './services/storageService';
import { firebaseService } from './services/firebaseService';
import DropZone from './components/DropZone';
import ReceiptTable from './components/ReceiptTable';
import InvoiceView from './components/InvoiceView';
import ImageModal from './components/ImageModal';
import Toast from './components/Toast';
import CloudSetupModal from './components/CloudSetupModal';
import { Loader2, Zap, Trash2, Play, Pause, RefreshCw, Printer, Download, Upload as UploadIcon, CheckCircle2, Cloud, CloudOff, Share2, Settings } from 'lucide-react';

// Reduced from 3 to 1 to prevent Rate Limit (429) errors on free tier
const CONCURRENCY_LIMIT = 1;

function App() {
  const [invoiceId, setInvoiceId] = useState<string>('');
  const [receipts, setReceipts] = useState<ReceiptData[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [toast, setToast] = useState<{ message: string, isVisible: boolean }>({ message: '', isVisible: false });
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('IDLE');
  const [isImporting, setIsImporting] = useState(false);
  const [isSetupOpen, setIsSetupOpen] = useState(false);
  
  // Track if initial load is done to prevent overwriting DB with empty state
  const [isLoaded, setIsLoaded] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Generate a signature based on metadata to detect exact file duplicates
  const getFileSignature = (file: File) => `${file.name}-${file.size}-${file.lastModified}`;

  // Helper to sanitize date string to YYYY-MM-DD or empty
  const sanitizeDate = (dateStr: string | undefined): string => {
    if (!dateStr) return '';
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    return dateRegex.test(dateStr) ? dateStr : '';
  };

  // Helper to clean receipts data (sanitize dates, etc.)
  const sanitizeReceipts = (data: ReceiptData[]): ReceiptData[] => {
    return data.map(r => ({
        ...r,
        date: sanitizeDate(r.date)
    }));
  };

  // Helper to create initial receipt objects
  const createReceiptsFromFiles = (files: File[]): ReceiptData[] => {
    return files.map(file => ({
      id: Math.random().toString(36).substring(7),
      originalFile: file,
      fileSignature: getFileSignature(file),
      merchant: 'Pending...',
      date: '',
      total: 0,
      currency: '',
      category: '',
      status: ProcessingStatus.PENDING,
      notes: '',
      reviewStatus: 'UNREVIEWED',
    }));
  };

  // Safe wrapper for URL updates
  const updateUrlHash = (hash: string) => {
    try {
      // In some environments (like blob URLs), replaceState might fail or be restricted
      if (window.location.protocol !== 'blob:') {
         window.history.replaceState(null, '', `#${hash}`);
      }
    } catch (e) {
      // Ignore security errors in sandboxed environments
      console.warn("Could not update URL history:", e);
    }
  };

  // --- Persistence Logic ---

  // 1. Initialize Session (Load or Create) and Backend
  useEffect(() => {
    // Attempt to init firebase immediately
    firebaseService.initialize();

    const initSession = async () => {
      const hash = window.location.hash.substring(1); // Remove '#'
      
      // Check for Cloud ID
      if (hash.startsWith('cloud:')) {
         const cloudId = hash.replace('cloud:', '');
         
         setInvoiceId(cloudId);
         setToast({ message: 'Loading...', isVisible: true });
         setIsImporting(true);
         try {
             const data = await firebaseService.loadSession(cloudId);
             setReceipts(sanitizeReceipts(data));
             setSaveStatus('CLOUD_SAVED');
             setToast({ message: 'Session loaded!', isVisible: true });
         } catch (e: any) {
             console.error("Cloud load failed", e);
             if (e.message === 'FIREBASE_CONFIG_MISSING') {
                setToast({ message: 'Backend config missing.', isVisible: true });
                setIsSetupOpen(true); // Open setup if they tried to load a cloud link but have no config
             } else {
                setToast({ message: e.message || 'Failed to load from cloud.', isVisible: true });
             }
         } finally {
             setIsImporting(false);
         }
         setIsLoaded(true);
         return;
      }

      // Fallback to Local DB
      if (hash) {
        try {
          const session = await storageService.loadSession(hash);
          if (session) {
            setInvoiceId(session.id);
            setReceipts(sanitizeReceipts(session.receipts));
            setSaveStatus('SAVED');
            setToast({ message: 'Loaded from local database.', isVisible: true });
          } else {
             setToast({ message: 'Not found. Starting new workspace.', isVisible: true });
             const newId = storageService.generateId();
             setInvoiceId(newId);
             updateUrlHash(newId);
          }
        } catch (err) {
          console.error("Failed to load session", err);
          setToast({ message: 'Error loading data.', isVisible: true });
        }
      } else {
        const newId = storageService.generateId();
        setInvoiceId(newId);
        updateUrlHash(newId);
      }
      setIsLoaded(true);
    };

    initSession();
  }, []);

  // 2. Continuous Auto-Save (Local + Cloud)
  useEffect(() => {
    if (!isLoaded || !invoiceId) return;

    const syncData = async () => {
      setSaveStatus('SAVING');
      
      // A. Save to Local IndexedDB (Fast, always works)
      try {
        await storageService.saveSession(invoiceId, receipts);
      } catch (err) {
        console.error("Failed to save local", err);
      }

      // B. Save to Firebase Cloud (If configured)
      if (firebaseService.isConfigured()) {
          try {
             await firebaseService.saveSession(invoiceId, receipts);
             setSaveStatus('CLOUD_SAVED');
             
             // Update URL to be shareable if it isn't already
             if (!window.location.hash.includes('cloud:')) {
                 updateUrlHash(`cloud:${invoiceId}`);
             }
          } catch (e) {
             console.warn("Cloud auto-save failed", e);
             // Don't show toast for auto-save errors to avoid spamming, but reset status
             setSaveStatus('ERROR'); 
          }
      } else {
          setSaveStatus('SAVED');
      }
    };

    // Debounce save by 1 second (faster response)
    const timeoutId = setTimeout(syncData, 1000);
    return () => clearTimeout(timeoutId);
  }, [receipts, invoiceId, isLoaded]);

  // --- End Persistence Logic ---

  const handleExportSession = async () => {
    try {
        setToast({ message: 'Preparing download...', isVisible: true });
        const jsonString = await storageService.exportSessionToJson(receipts);
        const blob = new Blob([jsonString], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `invoice-${new Date().toISOString().slice(0,10)}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setToast({ message: 'Saved.', isVisible: true });
    } catch (e) {
        console.error("Export failed", e);
        setToast({ message: 'Failed to export.', isVisible: true });
    }
  };

  const handleShare = async () => {
    // 1. Check if configured
    if (!firebaseService.isConfigured()) {
        setIsSetupOpen(true);
        return;
    }

    setToast({ message: 'Syncing...', isVisible: true });
    setSaveStatus('CLOUD_SAVING');
    
    try {
        // 2. Force a save
        await firebaseService.saveSession(invoiceId, receipts);
        setSaveStatus('CLOUD_SAVED');
        
        // 3. Construct URL
        const baseUrl = window.location.href.split('#')[0];
        const shareUrl = `${baseUrl}#cloud:${invoiceId}`;
        
        // 4. Update Browser URL
        updateUrlHash(`cloud:${invoiceId}`);

        // 5. Copy to Clipboard
        try {
            await navigator.clipboard.writeText(shareUrl);
            setToast({ message: 'Copied to clipboard!', isVisible: true });
        } catch (clipboardError) {
             console.error("Clipboard failed", clipboardError);
             prompt("Copy this URL to share:", shareUrl);
             setToast({ message: 'Ready to share.', isVisible: true });
        }
        
    } catch (e: any) {
        console.error("Share failed", e);
        setSaveStatus('ERROR');
        if (e.message === 'FIREBASE_CONFIG_MISSING') {
            setIsSetupOpen(true);
            setToast({ message: 'Backend config needed.', isVisible: true });
        } else {
            // Display specific error message from service
            setToast({ message: e.message || 'Sync failed. Check config.', isVisible: true });
        }
    }
  };

  const handleSetupSave = (config: CloudConfig) => {
    firebaseService.setConfig(config);
    setToast({ message: 'Backend connected!', isVisible: true });
  };

  const handleImportSession = async (file: File) => {
    setIsImporting(true);
    setToast({ message: 'Importing...', isVisible: true });
    try {
      const text = await file.text();
      const importedReceipts = await storageService.importSessionFromJson(text);
      setReceipts(sanitizeReceipts(importedReceipts));
      setToast({ message: 'Loaded successfully!', isVisible: true });
    } catch (error) {
      console.error("Import failed", error);
      setToast({ message: 'Failed to import.', isVisible: true });
    } finally {
      setIsImporting(false);
    }
  };

  const handleFilesSelected = (files: File[]) => {
    const jsonFile = files.find(f => f.name.endsWith('.json') || f.type === 'application/json');
    if (jsonFile) {
        if (confirm("Load from file? Current unsaved work will be replaced.")) {
            handleImportSession(jsonFile);
        }
        return;
    }

    const existingSignatures = new Set(receipts.map(r => r.fileSignature));
    const uniqueFiles: File[] = [];
    let duplicatesCount = 0;

    files.forEach(file => {
      const sig = getFileSignature(file);
      if (existingSignatures.has(sig)) {
        duplicatesCount++;
      } else {
        uniqueFiles.push(file);
        existingSignatures.add(sig); 
      }
    });

    if (duplicatesCount > 0) {
      setToast({ 
        message: `Skipped ${duplicatesCount} duplicate${duplicatesCount > 1 ? 's' : ''}.`, 
        isVisible: true 
      });
    }

    if (uniqueFiles.length > 0) {
      const newReceipts = createReceiptsFromFiles(uniqueFiles);
      setReceipts(prev => [...prev, ...newReceipts]);
      if (isPaused) setIsPaused(false);
    }
  };

  const retryFailed = () => {
    setReceipts(prev => prev.map(r => 
      r.status === ProcessingStatus.ERROR 
        ? { ...r, status: ProcessingStatus.PENDING, errorMessage: undefined } 
        : r
    ));
    setIsPaused(false);
  };

  // Queue Processing Logic
  useEffect(() => {
    const processQueue = async () => {
      if (isPaused) {
        setIsProcessing(false);
        return;
      }

      const pendingReceipts = receipts.filter(r => r.status === ProcessingStatus.PENDING);
      
      if (pendingReceipts.length === 0) {
        if (receipts.some(r => r.status === ProcessingStatus.PROCESSING)) {
            return;
        }
        setIsProcessing(false);
        return;
      }

      setIsProcessing(true);

      const processingCount = receipts.filter(r => r.status === ProcessingStatus.PROCESSING).length;
      const availableSlots = CONCURRENCY_LIMIT - processingCount;

      if (availableSlots <= 0) return;

      const nextBatch = pendingReceipts.slice(0, availableSlots);

      setReceipts(prev => prev.map(r => 
        nextBatch.find(b => b.id === r.id) 
          ? { ...r, status: ProcessingStatus.PROCESSING } 
          : r
      ));

      nextBatch.forEach(async (receipt) => {
        try {
          const data = await extractReceiptData(receipt.originalFile);
          
          await new Promise(resolve => setTimeout(resolve, 3000));

          setReceipts(prev => {
            const updatedReceipts = prev.map(r => {
              if (r.id === receipt.id) {
                const total = typeof data.total === 'number' ? data.total : parseFloat(data.total) || 0;
                const merchant = data.merchant || 'Unknown';
                
                // Validate date format YYYY-MM-DD
                const date = sanitizeDate(data.date);
                
                const isLogicalDuplicate = prev.some(existing => 
                  existing.id !== receipt.id &&
                  existing.status === ProcessingStatus.COMPLETED &&
                  existing.merchant === merchant &&
                  existing.date === date &&
                  Math.abs(existing.total - total) < 0.01 
                );

                return {
                  ...r,
                  merchant: merchant,
                  date: date,
                  total: total,
                  currency: data.currency || 'USD',
                  category: data.category || 'Uncategorized',
                  status: ProcessingStatus.COMPLETED,
                  isDuplicate: isLogicalDuplicate
                };
              }
              return r;
            });
            return updatedReceipts;
          });
        } catch (error: any) {
          console.error(`Error processing ${receipt.originalFile.name}:`, error);
          
          await new Promise(resolve => setTimeout(resolve, 3000));

          setReceipts(prev => prev.map(r => {
            if (r.id === receipt.id) {
              return {
                ...r,
                status: ProcessingStatus.ERROR,
                errorMessage: error.message || 'Failed to extract data'
              };
            }
            return r;
          }));
        }
      });
    };

    processQueue();
  }, [receipts, isPaused]); 

  const handleRemoveReceipt = (id: string) => {
    setReceipts(prev => prev.filter(r => r.id !== id));
  };

  const handleUpdateReceipt = (id: string, field: keyof ReceiptData, value: any) => {
    setReceipts(prev => prev.map(r => {
      if (r.id === id) {
        return { ...r, [field]: value };
      }
      return r;
    }));
  };

  const clearAll = () => {
    if (window.confirm("Are you sure you want to clear all receipts? This cannot be undone.")) {
        setReceipts([]);
        setIsPaused(false);
        updateUrlHash(storageService.generateId());
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // Calculate progress
  const totalFiles = receipts.length;
  const completedFiles = receipts.filter(r => r.status === ProcessingStatus.COMPLETED).length;
  const errorFiles = receipts.filter(r => r.status === ProcessingStatus.ERROR).length;
  const processedCount = completedFiles + errorFiles;
  const progressPercentage = totalFiles === 0 ? 0 : Math.round((processedCount / totalFiles) * 100);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans selection:bg-blue-100">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50 print:hidden">
        <div className="max-w-[95%] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 p-2 rounded-lg text-white">
              <Zap className="w-5 h-5" fill="currentColor" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 leading-none">AutoInvoice AI</h1>
              <div className="flex items-center gap-2">
                 {saveStatus === 'SAVED' && (
                  <span className="text-[10px] text-green-600 font-medium flex items-center gap-1 mt-1">
                    <CheckCircle2 className="w-3 h-3" /> Synced (Local)
                  </span>
                )}
                 {saveStatus === 'SAVING' && (
                  <span className="text-[10px] text-blue-500 font-medium flex items-center gap-1 mt-1">
                    <Loader2 className="w-3 h-3 animate-spin" /> Saving...
                  </span>
                )}
                 {saveStatus === 'CLOUD_SAVING' && (
                  <span className="text-[10px] text-purple-500 font-medium flex items-center gap-1 mt-1">
                    <Loader2 className="w-3 h-3 animate-spin" /> Syncing...
                  </span>
                )}
                {saveStatus === 'CLOUD_SAVED' && (
                  <span className="text-[10px] text-purple-600 font-medium flex items-center gap-1 mt-1">
                    <Cloud className="w-3 h-3" /> Synced
                  </span>
                )}
                {saveStatus === 'ERROR' && (
                  <span className="text-[10px] text-red-500 font-medium flex items-center gap-1 mt-1">
                    <CloudOff className="w-3 h-3" /> Sync Failed
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4">
             {/* Progress Indicator */}
             {(isProcessing || progressPercentage > 0) && totalFiles > 0 && (
                <div className="hidden sm:flex items-center gap-3 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-200">
                    {isPaused ? (
                       <span className="text-xs font-medium text-slate-500 flex items-center gap-1">
                          <Pause className="w-3 h-3" /> Paused
                       </span>
                    ) : (
                        processedCount < totalFiles ? (
                           <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                        ) : (
                           <span className="text-xs font-medium text-green-600">Done</span>
                        )
                    )}
                    
                    <span className="text-xs font-medium text-slate-700">
                        {processedCount}/{totalFiles}
                    </span>
                    <div className="w-24 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div 
                            className={`h-full transition-all duration-500 ease-out ${errorFiles > 0 ? 'bg-orange-500' : 'bg-blue-600'}`}
                            style={{ width: `${progressPercentage}%` }}
                        />
                    </div>
                </div>
             )}

             {/* Controls */}
             <div className="flex items-center gap-2 border-l border-slate-200 pl-4">
                 
                 {errorFiles > 0 && (
                     <button
                        onClick={retryFailed}
                        className="flex items-center gap-1.5 text-xs font-medium bg-red-50 text-red-600 hover:bg-red-100 px-3 py-1.5 rounded-full transition-colors"
                     >
                         <RefreshCw className="w-3 h-3" />
                         Retry {errorFiles} Failed
                     </button>
                 )}

                 {receipts.length > 0 && processedCount < totalFiles && (
                    <button
                        onClick={() => setIsPaused(!isPaused)}
                        className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full transition-colors ${
                            isPaused 
                            ? 'bg-blue-50 text-blue-700 hover:bg-blue-100' 
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                    >
                        {isPaused ? <Play className="w-3 h-3 fill-current" /> : <Pause className="w-3 h-3 fill-current" />}
                        {isPaused ? 'Resume' : 'Pause'}
                    </button>
                 )}

                 <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={(e) => e.target.files?.[0] && handleImportSession(e.target.files[0])}
                    className="hidden"
                    accept=".json,application/json"
                 />

                 <button
                    onClick={handleShare}
                    disabled={receipts.length === 0}
                    className="flex items-center gap-1.5 text-xs font-medium bg-purple-600 text-white hover:bg-purple-700 px-3 py-1.5 rounded-full transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <Share2 className="w-3 h-3" />
                    Share
                </button>

                 <button
                    onClick={handleExportSession}
                    disabled={receipts.length === 0}
                    className="flex items-center gap-1.5 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 px-3 py-1.5 rounded-full transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <Download className="w-3 h-3" />
                    Save
                </button>

                 <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1.5 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 px-3 py-1.5 rounded-full transition-colors shadow-sm"
                >
                    <UploadIcon className="w-3 h-3" />
                    Open
                </button>

                 <button
                    onClick={handlePrint}
                    disabled={receipts.length === 0}
                    className="flex items-center gap-1.5 text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 px-3 py-1.5 rounded-full transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <Printer className="w-3 h-3" />
                    Print
                </button>
                 
                 {receipts.length > 0 && (
                    <button 
                        onClick={clearAll}
                        className="p-2 text-slate-400 hover:text-red-500 transition-colors rounded-full hover:bg-red-50"
                        title="Clear All"
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>
                 )}
             </div>
          </div>
        </div>
      </header>

      <main className="max-w-[95%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Input Section */}
        {receipts.length === 0 ? (
           <div className="max-w-2xl mx-auto mt-20 print:hidden">
              <div className="text-center mb-8">
                  <h2 className="text-3xl font-bold text-slate-900 mb-4">Transform Receipts into Invoices</h2>
                  <p className="text-lg text-slate-600">
                      Upload bulk receipts (70+) and let AI extract the details instantly.
                  </p>
                  <p className="text-sm text-slate-400 mt-2">
                     Powered by Gemini Flash Lite.
                  </p>
              </div>
              <DropZone onFilesSelected={handleFilesSelected} />
           </div>
        ) : (
            <div className="flex flex-col gap-8 print:block">
                {/* Top Row: DropZone + Invoice */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 print:block">
                    <div className="print:hidden">
                        <DropZone onFilesSelected={handleFilesSelected} />
                    </div>
                    <div className="print:w-full">
                        <InvoiceView receipts={receipts} />
                    </div>
                </div>

                {/* Bottom Row: Table */}
                <div className="print:hidden">
                     <ReceiptTable 
                        receipts={receipts} 
                        onRemove={handleRemoveReceipt}
                        onUpdate={handleUpdateReceipt}
                        onView={(receipt) => setSelectedFile(receipt.originalFile)}
                    />
                </div>
            </div>
        )}
      </main>
      
      <ImageModal 
        file={selectedFile} 
        onClose={() => setSelectedFile(null)} 
      />
      <Toast 
        message={toast.message} 
        isVisible={toast.isVisible} 
        onClose={() => setToast(prev => ({ ...prev, isVisible: false }))} 
      />
      
      <CloudSetupModal
        isOpen={isSetupOpen}
        onClose={() => setIsSetupOpen(false)}
        onSave={handleSetupSave}
        existingConfig={firebaseService.getConfig()}
      />
    </div>
  );
}

export default App;