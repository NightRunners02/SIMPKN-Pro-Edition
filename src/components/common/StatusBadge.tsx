import React from 'react';

interface StatusBadgeProps {
  status: string;
  context?: 'registration' | 'default';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, context = 'default' }) => {
  let label = status;
  let colorClass = 'text-slate-600 dark:text-slate-400';

  switch (status.toLowerCase()) {
    case 'approved':
    case 'verified':
    case 'completed':
      if (context === 'registration') {
        label = 'Dikonfirmasi';
      } else {
        label = status === 'verified' ? 'Disetujui' : status === 'completed' ? 'Selesai' : 'Disetujui';
      }
      colorClass = 'text-emerald-700 dark:text-emerald-400 font-semibold';
      break;
    case 'submitted':
      label = context === 'registration' ? 'Menunggu Konfirmasi' : 'Diajukan';
      colorClass = 'text-blue-700 dark:text-blue-400 font-semibold';
      break;
    case 'under_review':
    case 'reviewing':
      label = context === 'registration' ? 'Menunggu Konfirmasi' : 'Sedang Ditinjau';
      colorClass = 'text-amber-700 dark:text-amber-400 font-semibold';
      break;
    case 'revision_required':
      label = 'Perlu Perbaikan';
      colorClass = 'text-amber-700 dark:text-amber-400 font-semibold';
      break;
    case 'rejected':
      label = 'Ditolak';
      colorClass = 'text-rose-700 dark:text-rose-400 font-semibold';
      break;
    case 'cancelled':
      label = context === 'registration' ? 'Penempatan Dibatalkan' : 'Dibatalkan';
      colorClass = 'text-rose-700 dark:text-rose-400 font-semibold';
      break;
    case 'pending':
      label = 'Menunggu';
      colorClass = 'text-amber-700 dark:text-amber-400 font-semibold';
      break;
    case 'scheduled':
      label = 'Terjadwal';
      colorClass = 'text-indigo-700 dark:text-indigo-400 font-semibold';
      break;
    case 'requested':
      label = 'Menunggu Jadwal';
      colorClass = 'text-slate-700 dark:text-slate-300 font-semibold';
      break;
    case 'draft':
      label = context === 'registration' ? 'Draft Pendaftaran' : 'Draf';
      colorClass = 'text-slate-500 dark:text-slate-400 font-semibold';
      break;
    default:
      label = status;
  }

  return (
    <span className={`inline-flex items-center text-xs tracking-normal ${colorClass}`}>
      {label}
    </span>
  );
};
