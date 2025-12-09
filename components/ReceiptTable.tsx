import React from 'react';
import { ReceiptData, ProcessingStatus } from '../types';
import { Loader2, XCircle, Eye, Copy, FileText, Image as ImageIcon, Flag, Check } from 'lucide-react';

interface ReceiptTableProps {
  receipts: ReceiptData[];
  onRemove: (id: string) => void;
  onUpdate: (id: string, field: keyof ReceiptData, value: any) => void;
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
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider w-24">Status</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider max-w-[120px]">File</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider w-32">Date</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Merchant</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Category</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Notes</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Amount</th>
              <th className="py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider w-10"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {receipts.map((receipt) => {
               const isApproved = receipt.reviewStatus === 'APPROVED';
               const isFlagged = receipt.reviewStatus === 'FLAGGED';
               const rowClass = isApproved ? 'bg-green-50/50' : isFlagged ? 'bg-yellow-50/50' : receipt.isDuplicate ? 'bg-orange-50/30' : '';

               return (
              <tr key={receipt.id} className={`hover:bg-slate-50/80 transition-colors group/row ${rowClass}`}>
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2">
                    {/* Processing State Icons */}
                    {receipt.status === ProcessingStatus.PROCESSING && (
                        <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
                    )}
                    {receipt.status === ProcessingStatus.PENDING && (
                        <div className="w-5 h-5 rounded-full border-2 border-slate-200" />
                    )}
                    {receipt.status === ProcessingStatus.ERROR && (
                        <div className="group relative">
                        <XCircle className="w-5 h-5 text-red-500 cursor-help" />
                        <div className="absolute left-6 top-0 hidden group-hover:block bg-red-800 text-white text-xs p-2 rounded w-48 z-20">
                            {receipt.errorMessage || 'Unknown error'}
                        </div>
                        </div>
                    )}
                    
                    {/* Review Controls (Only when completed) */}
                    {receipt.status === ProcessingStatus.COMPLETED && (
                        <div className="flex items-center gap-1">
                            <button
                                onClick={() => onUpdate(receipt.id, 'reviewStatus', isApproved ? 'UNREVIEWED' : 'APPROVED')}
                                className={`p-1 rounded-md transition-colors ${
                                    isApproved ? 'bg-green-100 text-green-600' : 'text-slate-300 hover:text-green-500 hover:bg-slate-100'
                                }`}
                                title="Approve"
                            >
                                <Check className="w-4 h-4" strokeWidth={isApproved ? 3 : 2} />
                            </button>
                            <button
                                onClick={() => onUpdate(receipt.id, 'reviewStatus', isFlagged ? 'UNREVIEWED' : 'FLAGGED')}
                                className={`p-1 rounded-md transition-colors ${
                                    isFlagged ? 'bg-yellow-100 text-yellow-600' : 'text-slate-300 hover:text-yellow-500 hover:bg-slate-100'
                                }`}
                                title="Flag for Review"
                            >
                                <Flag className="w-4 h-4" fill={isFlagged ? 'currentColor' : 'none'} />
                            </button>
                        </div>
                    )}
                    
                    {/* Duplicate Indicator */}
                     {receipt.status === ProcessingStatus.COMPLETED && receipt.isDuplicate && (
                        <div className="group relative cursor-help ml-1">
                        <Copy className="w-4 h-4 text-orange-400" />
                        <div className="absolute left-6 top-0 hidden group-hover:block bg-orange-800 text-white text-xs p-2 rounded w-48 z-20">
                            Potential duplicate detected
                        </div>
                        </div>
                    )}
                  </div>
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
                      <span className="truncate max-w-[120px] font-medium block">{receipt.originalFile.name}</span>
                      <Eye className="w-4 h-4 text-slate-400 group-hover/btn:text-blue-500 transition-colors ml-auto flex-shrink-0" />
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
                <td className="py-3 px-4">
                  <input
                    type="text"
                    className="bg-transparent border-none text-sm text-slate-500 focus:ring-1 focus:ring-blue-500 rounded p-1 w-full placeholder:text-slate-300"
                    value={receipt.notes}
                    placeholder="Add notes..."
                    onChange={(e) => onUpdate(receipt.id, 'notes', e.target.value)}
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
            );})}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ReceiptTable;