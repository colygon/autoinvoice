import React from 'react';
import { ReceiptData, ProcessingStatus } from '../types';
import { Loader2, CheckCircle2, XCircle, Eye, Copy, FileText, Image as ImageIcon, RefreshCw } from 'lucide-react';

interface ReceiptTableProps {
  receipts: ReceiptData[];
  onRemove: (id: string) => void;
  onUpdate: (id: string, field: keyof ReceiptData, value: string | number) => void;
  onView: (receipt: ReceiptData) => void;
}

const ReceiptTable: React.FC<ReceiptTableProps> = ({ receipts, onRemove, onUpdate, onView }) => {
  if (receipts.length === 0) return null;

  return (
    <div className="w-full bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-full max-h-[600px]">
      <div className="overflow-auto custom-scrollbar flex-grow">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 sticky top-0 z-10 shadow-sm">
            <tr>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider w-16">Status</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">File</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Date</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Merchant</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Category</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Amount</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider w-10"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {receipts.map((receipt) => (
              <tr key={receipt.id} className={`hover:bg-slate-50/50 transition-colors group/row ${receipt.isDuplicate ? 'bg-orange-50/30' : ''}`}>
                <td className="py-3 px-4">
                  {receipt.status === ProcessingStatus.PROCESSING && (
                    <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
                  )}
                  {receipt.status === ProcessingStatus.COMPLETED && !receipt.isDuplicate && (
                    <CheckCircle2 className="w-5 h-5 text-green-500" />
                  )}
                   {receipt.status === ProcessingStatus.COMPLETED && receipt.isDuplicate && (
                    <div className="group relative cursor-help">
                      <Copy className="w-5 h-5 text-orange-500" />
                      <div className="absolute left-6 top-0 hidden group-hover:block bg-orange-800 text-white text-xs p-2 rounded w-48 z-20">
                        Potential duplicate detected
                      </div>
                    </div>
                  )}
                  {receipt.status === ProcessingStatus.ERROR && (
                    <div className="group relative">
                      <XCircle className="w-5 h-5 text-red-500 cursor-help" />
                      <div className="absolute left-6 top-0 hidden group-hover:block bg-red-800 text-white text-xs p-2 rounded w-48 z-20">
                        {receipt.errorMessage || 'Unknown error'}
                      </div>
                    </div>
                  )}
                  {receipt.status === ProcessingStatus.PENDING && (
                    <div className="w-5 h-5 rounded-full border-2 border-slate-200" />
                  )}
                </td>
                <td className="py-3 px-4">
                   <button 
                      onClick={() => onView(receipt)}
                      className="flex items-center gap-2 text-sm text-slate-700 hover:text-blue-600 transition-colors w-full text-left group/btn"
                      title="View Receipt File"
                   >
                      {receipt.originalFile.type === 'application/pdf' ? (
                          <FileText className="w-4 h-4 text-red-500 flex-shrink-0" />
                      ) : (
                          <ImageIcon className="w-4 h-4 text-blue-500 flex-shrink-0" />
                      )}
                      <span className="truncate max-w-[140px] font-medium">{receipt.originalFile.name}</span>
                      <Eye className="w-4 h-4 opacity-0 group-hover/btn:opacity-100 text-blue-500 transition-opacity ml-auto" />
                   </button>
                   {receipt.isDuplicate && <span className="text-[10px] text-orange-600 font-medium block mt-0.5 ml-6">Duplicate Content</span>}
                </td>
                <td className="py-3 px-4">
                  <input
                    type="date"
                    className="bg-transparent border-none text-sm text-slate-700 focus:ring-1 focus:ring-blue-500 rounded p-1 w-full"
                    value={receipt.date}
                    onChange={(e) => onUpdate(receipt.id, 'date', e.target.value)}
                    disabled={receipt.status !== ProcessingStatus.COMPLETED}
                  />
                </td>
                <td className="py-3 px-4">
                  <input
                    type="text"
                    className="bg-transparent border-none text-sm text-slate-800 font-medium focus:ring-1 focus:ring-blue-500 rounded p-1 w-full"
                    value={receipt.merchant}
                    placeholder="Unknown Merchant"
                    onChange={(e) => onUpdate(receipt.id, 'merchant', e.target.value)}
                    disabled={receipt.status !== ProcessingStatus.COMPLETED}
                  />
                </td>
                 <td className="py-3 px-4">
                  <input
                    type="text"
                    className="bg-transparent border-none text-sm text-slate-600 focus:ring-1 focus:ring-blue-500 rounded p-1 w-full"
                    value={receipt.category}
                    placeholder="Uncategorized"
                    onChange={(e) => onUpdate(receipt.id, 'category', e.target.value)}
                    disabled={receipt.status !== ProcessingStatus.COMPLETED}
                  />
                </td>
                <td className="py-3 px-4 text-right">
                   <div className="flex items-center justify-end gap-1">
                    <span className="text-xs text-slate-400">{receipt.currency}</span>
                    <input
                      type="number"
                      step="0.01"
                      className="bg-transparent border-none text-sm text-slate-800 font-bold focus:ring-1 focus:ring-blue-500 rounded p-1 w-24 text-right"
                      value={receipt.total}
                      onChange={(e) => onUpdate(receipt.id, 'total', parseFloat(e.target.value))}
                      disabled={receipt.status !== ProcessingStatus.COMPLETED}
                    />
                   </div>
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    onClick={() => onRemove(receipt.id)}
                    className="text-slate-400 hover:text-red-500 p-1 rounded transition-colors"
                    title="Remove"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ReceiptTable;