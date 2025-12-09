import React, { useEffect, useState } from 'react';
import { X, ZoomIn, ZoomOut } from 'lucide-react';

interface ImageModalProps {
  file: File | null;
  onClose: () => void;
}

const ImageModal: React.FC<ImageModalProps> = ({ file, onClose }) => {
  const [src, setSrc] = useState<string>('');
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (file) {
      const url = URL.createObjectURL(file);
      setSrc(url);
      setScale(1); // Reset scale on new file
      return () => URL.revokeObjectURL(url);
    }
  }, [file]);

  // Handle escape key
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  if (!file) return null;

  const isPdf = file.type === 'application/pdf';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200" onClick={onClose}>
      <div 
        className="relative w-full max-w-5xl h-[90vh] bg-white rounded-xl shadow-2xl overflow-hidden flex flex-col" 
        onClick={e => e.stopPropagation()}
      >
         {/* Header */}
         <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-white z-10 flex-none">
            <div className="flex flex-col">
                <h3 className="font-semibold text-slate-900 truncate max-w-md">{file.name}</h3>
                <span className="text-xs text-slate-500">{(file.size / 1024).toFixed(0)} KB • {file.type}</span>
            </div>
            <div className="flex items-center gap-2">
                 {!isPdf && (
                   <>
                     <button 
                        onClick={() => setScale(s => Math.max(0.5, s - 0.25))}
                        className="p-2 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors"
                        title="Zoom Out"
                     >
                        <ZoomOut className="w-5 h-5" />
                     </button>
                     <span className="text-xs font-medium text-slate-400 w-12 text-center">{Math.round(scale * 100)}%</span>
                     <button 
                        onClick={() => setScale(s => Math.min(3, s + 0.25))}
                        className="p-2 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors"
                        title="Zoom In"
                     >
                        <ZoomIn className="w-5 h-5" />
                     </button>
                     <div className="w-px h-6 bg-slate-200 mx-2"></div>
                   </>
                 )}
                <button 
                    onClick={onClose} 
                    className="p-2 hover:bg-red-50 hover:text-red-500 rounded-lg text-slate-400 transition-colors"
                    title="Close (Esc)"
                >
                    <X className="w-6 h-6" />
                </button>
            </div>
         </div>

         {/* Content Area */}
         <div className={`flex-1 overflow-auto bg-slate-100 relative flex items-center justify-center ${isPdf ? 'p-0' : 'p-8'}`}>
             {/* Checkered pattern for transparency (Images only) */}
            {!isPdf && <div className="absolute inset-0 opacity-[0.03]" 
                style={{ backgroundImage: 'radial-gradient(#000 1px, transparent 1px)', backgroundSize: '20px 20px' }}
            ></div>}
            
            {isPdf ? (
                <iframe 
                    src={src} 
                    title={file.name}
                    className="w-full h-full border-none"
                />
            ) : (
                <img 
                    src={src} 
                    alt={file.name} 
                    className="transition-transform duration-200 ease-out origin-center shadow-lg bg-white"
                    style={{ transform: `scale(${scale})` }}
                />
            )}
         </div>
      </div>
    </div>
  );
};

export default ImageModal;