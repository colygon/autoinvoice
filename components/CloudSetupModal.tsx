import React, { useState } from 'react';
import { X, Cloud, Check, AlertCircle } from 'lucide-react';
import { CloudConfig } from '../types';

interface CloudSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (config: CloudConfig) => void;
  existingConfig?: CloudConfig | null;
}

const CloudSetupModal: React.FC<CloudSetupModalProps> = ({ isOpen, onClose, onSave, existingConfig }) => {
  const [configJson, setConfigJson] = useState(existingConfig ? JSON.stringify(existingConfig, null, 2) : '');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSave = () => {
    try {
      const config = JSON.parse(configJson);
      // Basic validation
      if (!config.apiKey || !config.projectId) {
        throw new Error("Invalid config: Missing apiKey or projectId");
      }
      onSave(config);
      onClose();
    } catch (e) {
      setError("Invalid JSON format. Please copy the full config object from Firebase Console.");
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="bg-slate-900 px-6 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2 text-white">
            <Cloud className="w-5 h-5 text-blue-400" />
            <h3 className="font-semibold">Backend Setup</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="p-6">
          <p className="text-sm text-slate-600 mb-4">
            To enable cross-device sharing, you need to connect your own Firebase project.
            <br/><br/>
            1. Go to <a href="https://console.firebase.google.com" target="_blank" className="text-blue-600 hover:underline">Firebase Console</a> and create a project.<br/>
            2. Enable <b>Firestore</b> and <b>Storage</b>.<br/>
            3. Go to Project Settings &gt; General &gt; Your apps &gt; SDK setup and copy the `firebaseConfig` object.<br/>
            4. Paste it below.
          </p>

          <textarea
            className="w-full h-48 bg-slate-50 border border-slate-300 rounded-lg p-3 text-xs font-mono text-slate-700 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
            placeholder={'{ "apiKey": "...", "authDomain": "...", ... }'}
            value={configJson}
            onChange={(e) => {
              setConfigJson(e.target.value);
              setError('');
            }}
          />

          {error && (
            <div className="mt-3 flex items-center gap-2 text-red-600 text-sm bg-red-50 p-2 rounded">
              <AlertCircle className="w-4 h-4" />
              {error}
            </div>
          )}

          <div className="mt-6 flex justify-end gap-3">
             <button 
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
             >
                Cancel
             </button>
             <button 
                onClick={handleSave}
                className="px-4 py-2 text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-2"
             >
                <Check className="w-4 h-4" />
                Connect
             </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CloudSetupModal;