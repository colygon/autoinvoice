import React, { useRef, useState } from 'react';
import { Upload, FileJson } from 'lucide-react';

interface DropZoneProps {
  onFilesSelected: (files: File[]) => void;
}

const DropZone: React.FC<DropZoneProps> = ({ onFilesSelected }) => {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files).filter((file: File) => 
      file.type.startsWith('image/') || 
      file.type === 'application/pdf' ||
      file.type === 'application/json' ||
      file.name.endsWith('.json')
    );
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  const handleClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files).filter((file: File) => 
        file.type.startsWith('image/') || 
        file.type === 'application/pdf' ||
        file.type === 'application/json' ||
        file.name.endsWith('.json')
      );
      onFilesSelected(files);
    }
    // Reset value so the same file can be selected again if needed
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div
      onClick={handleClick}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`
        relative group cursor-pointer rounded-2xl border-2 border-dashed transition-all duration-300 ease-in-out p-10
        ${isDragging 
          ? 'border-blue-500 bg-blue-50/50 scale-[1.01]' 
          : 'border-slate-300 hover:border-blue-400 hover:bg-slate-50'
        }
      `}
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileInput}
        className="hidden"
        multiple
        accept="image/*,application/pdf,application/json"
      />
      
      <div className="flex flex-col items-center justify-center text-center space-y-4">
        <div className={`
          p-4 rounded-full transition-colors duration-300
          ${isDragging ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-400 group-hover:bg-blue-50 group-hover:text-blue-500'}
        `}>
          {isDragging ? <FileJson className="w-8 h-8" /> : <Upload className="w-8 h-8" />}
        </div>
        
        <div className="space-y-1">
          <h3 className="text-lg font-semibold text-slate-700">
            Upload Receipts
          </h3>
          <p className="text-sm text-slate-500 max-w-sm mx-auto">
            Drag & drop receipts or a saved <b>.json</b>.
            <br/>
            <span className="text-xs text-slate-400">Supports JPG, PNG, PDF & JSON</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default DropZone;