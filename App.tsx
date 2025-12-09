import React, { useState, useEffect, useCallback } from 'react';
import { ReceiptData, ProcessingStatus } from './types';
import { extractReceiptData } from './services/geminiService';
import DropZone from './components/DropZone';
import ReceiptTable from './components/ReceiptTable';
import InvoiceView from './components/InvoiceView';
import ImageModal from './components/ImageModal';
import Toast from './components/Toast';
import { Loader2, Zap, Trash2, Play, Pause, RefreshCw } from 'lucide-react';

// Reduced from 3 to 1 to prevent Rate Limit (429) errors on free tier
const CONCURRENCY_LIMIT = 1;

function App() {
  const [receipts, setReceipts] = useState<ReceiptData[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [toast, setToast] = useState<{ message: string, isVisible: boolean }>({ message: '', isVisible: false });

  // Generate a signature based on metadata to detect exact file duplicates
  const getFileSignature = (file: File) => `${file.name}-${file.size}-${file.lastModified}`;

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
    }));
  };

  const handleFilesSelected = (files: File[]) => {
    const existingSignatures = new Set(receipts.map(r => r.fileSignature));
    const uniqueFiles: File[] = [];
    let duplicatesCount = 0;

    files.forEach(file => {
      const sig = getFileSignature(file);
      if (existingSignatures.has(sig)) {
        duplicatesCount++;
      } else {
        uniqueFiles.push(file);
        existingSignatures.add(sig); // Add to local set to handle duplicates within the same upload batch
      }
    });

    if (duplicatesCount > 0) {
      setToast({ 
        message: `Skipped ${duplicatesCount} duplicate file${duplicatesCount > 1 ? 's' : ''}.`, 
        isVisible: true 
      });
    }

    if (uniqueFiles.length > 0) {
      const newReceipts = createReceiptsFromFiles(uniqueFiles);
      setReceipts(prev => [...prev, ...newReceipts]);
      // Auto-resume if adding files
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

  const retrySingle = (id: string) => {
    setReceipts(prev => prev.map(r => 
        r.id === id 
        ? { ...r, status: ProcessingStatus.PENDING, errorMessage: undefined } 
        : r
    ));
    setIsPaused(false);
  }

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
            // Still waiting for some to finish
            return;
        }
        setIsProcessing(false);
        return;
      }

      setIsProcessing(true);

      // Find how many are currently processing
      const processingCount = receipts.filter(r => r.status === ProcessingStatus.PROCESSING).length;
      const availableSlots = CONCURRENCY_LIMIT - processingCount;

      if (availableSlots <= 0) return;

      // Take next batch of pending items
      const nextBatch = pendingReceipts.slice(0, availableSlots);

      // Mark them as processing immediately to prevent duplicate pick-up
      setReceipts(prev => prev.map(r => 
        nextBatch.find(b => b.id === r.id) 
          ? { ...r, status: ProcessingStatus.PROCESSING } 
          : r
      ));

      // Process them
      nextBatch.forEach(async (receipt) => {
        try {
          const data = await extractReceiptData(receipt.originalFile);
          
          // Artificial delay to respect rate limits (Safe Mode: ~12-15 RPM)
          await new Promise(resolve => setTimeout(resolve, 3000));

          setReceipts(prev => {
            const updatedReceipts = prev.map(r => {
              if (r.id === receipt.id) {
                const total = typeof data.total === 'number' ? data.total : parseFloat(data.total) || 0;
                const merchant = data.merchant || 'Unknown';
                const date = data.date || '';
                
                // Check for logical duplicates (same merchant, date, total) in already COMPLETED receipts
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
          
          // Even on error, wait a bit before freeing the slot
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

  const handleUpdateReceipt = (id: string, field: keyof ReceiptData, value: string | number) => {
    setReceipts(prev => prev.map(r => {
      if (r.id === id) {
        return { ...r, [field]: value };
      }
      return r;
    }));
  };

  const clearAll = () => {
    if (window.confirm("Are you sure you want to clear all receipts?")) {
        setReceipts([]);
        setIsPaused(false);
    }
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 p-2 rounded-lg text-white">
              <Zap className="w-5 h-5" fill="currentColor" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">AutoInvoice AI</h1>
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

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Input Section */}
        {receipts.length === 0 ? (
           <div className="max-w-2xl mx-auto mt-20 print:hidden">
              <div className="text-center mb-8">
                  <h2 className="text-3xl font-bold text-slate-900 mb-4">Transform Receipts into Invoices</h2>
                  <p className="text-lg text-slate-600">
                      Upload bulk receipts (70+) and let AI extract the details instantly.
                  </p>
                  <p className="text-sm text-slate-400 mt-2">
                     Powered by Gemini Flash Lite. Optimized for high-volume processing.
                  </p>
              </div>
              <DropZone onFilesSelected={handleFilesSelected} isProcessing={isProcessing} />
           </div>
        ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 h-[calc(100vh-8rem)]">
                {/* Left Column: Table & Dropzone Mini */}
                <div className="lg:col-span-2 flex flex-col gap-6 h-full print:hidden">
                    <div className="flex-none">
                       <DropZone onFilesSelected={handleFilesSelected} isProcessing={isProcessing} />
                    </div>
                    
                    <div className="flex-grow min-h-0">
                        <ReceiptTable 
                            receipts={receipts} 
                            onRemove={handleRemoveReceipt}
                            onUpdate={handleUpdateReceipt}
                            onView={(receipt) => setSelectedFile(receipt.originalFile)}
                        />
                    </div>
                </div>

                {/* Right Column: Invoice Preview */}
                <div className="lg:col-span-1 h-full overflow-y-auto custom-scrollbar pb-10">
                    <div className="sticky top-0">
                        <InvoiceView receipts={receipts} />
                        
                        <div className="mt-6 bg-blue-50 border border-blue-100 rounded-lg p-4 print:hidden">
                            <h4 className="text-sm font-semibold text-blue-900 mb-2">Processing Tips</h4>
                            <ul className="text-xs text-blue-800 space-y-1 list-disc list-inside">
                                <li>Running in Safe Mode to conserve API quota.</li>
                                <li>Duplicate files are automatically skipped.</li>
                                <li>If processing stalls, use the Pause/Resume button.</li>
                                <li>Click "Retry Failed" if network errors occur.</li>
                            </ul>
                        </div>
                    </div>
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
    </div>
  );
}

export default App;