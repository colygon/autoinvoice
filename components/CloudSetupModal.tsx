import React, { useState } from 'react';
import { X, Cloud, Check, AlertCircle, ExternalLink } from 'lucide-react';
import { CloudConfig } from '../types';

interface CloudSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (config: CloudConfig) => void;
  existingConfig?: CloudConfig | null;
}

const CloudSetupModal: React.FC<CloudSetupModalProps> = ({ isOpen, onClose, onSave, existingConfig }) => {
  const [configJson, setConfigJson] = useState(existingConfig && existingConfig.apiKey ? JSON.stringify(existingConfig, null, 2) : '');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSave = () => {
    try {
      // Allow user to paste "const firebaseConfig = { ... }" or just "{ ... }"
      let cleanJson = configJson.trim();
      const match = cleanJson.match(/{[\s\S]*}/);
      if (match) {
          cleanJson = match[0];
      }

      const config = JSON.parse(cleanJson);
      // Basic validation
      if (!config.apiKey || !config.projectId) {
        throw new Error("Invalid config: Missing apiKey or projectId");
      }
      onSave(config);
      onClose();
    } catch (e) {
      setError("Invalid JSON. Please copy the object inside { ... }");
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="bg-slate-900 px-6 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2 text-white">
            <Cloud className="w-5 h-5 text-blue-400" />
            <h3 className="font-semibold">Backend Connection</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="p-6">
          <div className="text-sm text-slate-600 mb-4 space-y-3">
             <div className="flex items-start gap-3">
                <span className="bg-slate-100 text-slate-600 font-bold w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs">1</span>
                <p>
                    Go to <a href="https://console.firebase.google.com" target="_blank" className="text-blue-600 hover:underline inline-flex items-center gap-1">Firebase Console <ExternalLink className="w-3 h-3"/></a> and open your project.
                </p>
             </div>
             <div className="flex items-start gap-3">
                <span className="bg-slate-100 text-slate-600 font-bold w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs">2</span>
                <p>
                    Click the <b>Gear Icon</b> (Project Settings) in the top-left sidebar.
                </p>
             </div>
             <div className="flex items-start gap-3">
                <span className="bg-slate-100 text-slate-600 font-bold w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs">3</span>
                <p>
                    Scroll down to <b>"Your apps"</b>. Select the <b>&lt;/&gt;</b> (Web) icon.
                </p>
             </div>
             <div className="flex items-start gap-3">
                <span className="bg-slate-100 text-slate-600 font-bold w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs">4</span>
                <p>
                    Copy the <code>firebaseConfig</code> object (the code inside the braces <code>{`{ ... }`}</code>) and paste it below.
                </p>
             </div>
          </div>

          <textarea
            className="w-full h-40 bg-slate-50 border border-slate-300 rounded-lg p-3 text-xs font-mono text-slate-700 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
            placeholder={'{ \n  "apiKey": "AIzaSy...", \n  "authDomain": "...", \n  "projectId": "..." \n}'}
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
                Connect Backend
             </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CloudSetupModal;