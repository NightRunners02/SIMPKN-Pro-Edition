import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { Company, PKNRegistration } from '../../types/database';
import {
  evaluateStudentPKNAccess,
  formatConfirmedTimestamp
} from '../../utils/pknAccess';
import {
  Lock,
  ShieldCheck,
  Building2,
  CalendarDays,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  ArrowRight
} from 'lucide-react';

interface PelaksanaAccessGateProps {
  registrations: PKNRegistration[];
  companies: Company[];
  loading?: boolean;
  onNavigateToRegistration?: () => void;
  children: React.ReactNode;
}

export const PelaksanaAccessGate: React.FC<PelaksanaAccessGateProps> = ({
  registrations,
  companies,
  loading = false,
  onNavigateToRegistration,
  children,
}) => {
  const { user, role } = useAuth();

  if (role !== 'mahasiswa') {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="p-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs text-center text-xs text-slate-500">
        Memeriksa status konfirmasi pendaftaran PKN dan Direktori Instansi...
      </div>
    );
  }

  const evaluation = evaluateStudentPKNAccess(user?.id, registrations, companies);
  const reg = evaluation.registration;

  if (!evaluation.isUnlocked || !reg || !evaluation.verifiedCompany) {
    const statusMatrix = [
      { status: 'Belum Mendaftar', access: 'Terkunci', active: evaluation.code === 'unregistered' },
      { status: 'Draft Pendaftaran', access: 'Terkunci', active: evaluation.code === 'draft' },
      { status: 'Menunggu Konfirmasi', access: 'Terkunci', active: evaluation.code === 'pending_confirmation' },
      { status: 'Perlu Perbaikan', access: 'Terkunci', active: evaluation.code === 'revision_required' },
      { status: 'Ditolak', access: 'Terkunci', active: evaluation.code === 'rejected' },
      { status: 'Dikonfirmasi', access: 'Aktif', active: false },
      { status: 'Penempatan Dibatalkan', access: 'Terkunci', active: evaluation.code === 'cancelled' },
    ];

    return (
      <div className="space-y-6">
        <div className="p-6 sm:p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-2 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    Status Pendaftaran:
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-semibold">
                    {evaluation.statusLabel}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-mono text-[11px]">
                    Akses: {evaluation.accessLabel}
                  </span>
                </div>

                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  Akses Pelaksana PKN Belum Tersedia
                </h2>

                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Silakan selesaikan pendaftaran PKN dan tunggu konfirmasi dari Superadmin Prodi. Setelah pendaftaran dikonfirmasi dan penempatan instansi disetujui, seluruh fitur Pelaksana PKN akan terbuka secara otomatis.
                </p>

                {reg && (
                  <div className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Instansi Tujuan:</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {reg.company_name}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Periode PKN:</span>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {reg.start_date} s/d {reg.end_date}
                      </span>
                    </div>
                    {(reg.admin_notes || reg.rejection_reason) && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-start gap-2 text-rose-700 dark:text-rose-300">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold block">Catatan Superadmin Prodi:</span>
                          <span>{reg.rejection_reason || reg.admin_notes}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {onNavigateToRegistration && (
              <button
                type="button"
                onClick={onNavigateToRegistration}
                className="px-4 py-2.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-xl transition-colors flex items-center gap-2 shadow-xs shrink-0 self-start"
              >
                <span>Buka Pendaftaran PKN</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Matrix Status Akses */}
          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">
              Ketentuan Status Akses Pelaksana PKN
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {statusMatrix.map((row) => (
                <div
                  key={row.status}
                  className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                    row.active
                      ? 'border-red-700 dark:border-red-500 bg-red-50/60 dark:bg-red-950/30 font-semibold text-slate-900 dark:text-white'
                      : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <span className="truncate">{row.status}</span>
                  <span
                    className={`font-mono text-[11px] shrink-0 ${
                      row.access === 'Aktif'
                        ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {row.access}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Banner Informasi Penempatan Terkonfirmasi */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Validasi Pelaksana PKN & Direktori Instansi
              </span>
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Status pendaftaran: Dikonfirmasi</span>
              </span>
            </div>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Tanggal konfirmasi: {formatConfirmedTimestamp(reg)}
            {reg.confirmed_by_name ? ` · oleh ${reg.confirmed_by_name}` : ''}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 text-xs">
          <div className="flex items-start gap-2.5">
            <Building2 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                Nama instansi penempatan
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 block truncate">
                {evaluation.verifiedCompany.name}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <CalendarDays className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                Periode PKN
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 block">
                {reg.start_date} s/d {reg.end_date}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <UserCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                Dosen pembimbing
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 block truncate">
                {reg.lecturer_name || 'Menunggu penugasan dosen'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {children}
    </div>
  );
};
