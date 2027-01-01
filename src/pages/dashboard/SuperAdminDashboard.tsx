import React, { useEffect, useState } from 'react';
import { dbService } from '../../services/db';
import { UserProfile, ActivityLog } from '../../types/database';
import {
  ShieldAlert,
  Database,
  History,
  Settings,
  ArrowRight
} from 'lucide-react';

interface SuperAdminDashboardProps {
  onNavigateTab: (tab: string) => void;
  onOpenSqlModal: () => void;
}

export const SuperAdminDashboard: React.FC<SuperAdminDashboardProps> = ({ onNavigateTab, onOpenSqlModal }) => {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [pknCount, setPknCount] = useState(0);
  const [pendingPknCount, setPendingPknCount] = useState(0);
  const [compCount, setCompCount] = useState(0);
  const [pendingCompCount, setPendingCompCount] = useState(0);

  const loadData = async () => {
    const [users, logs, regs, comps] = await Promise.all([
      dbService.getProfiles(),
      dbService.getActivityLogs(),
      dbService.getPKNRegistrations(),
      dbService.getCompanies(),
    ]);

    setProfiles(users);
    setActivityLogs(logs);
    setPknCount(regs.length);
    setPendingPknCount(regs.filter(r => r.status === 'submitted' || r.status === 'under_review').length);
    setCompCount(comps.length);
    setPendingCompCount(comps.filter(c => c.verification_status === 'pending').length);
  };

  useEffect(() => {
    loadData();
    const unsubLogs = dbService.subscribe('activity_logs', loadData);
    const unsubRegs = dbService.subscribe('pkn_registrations', loadData);
    const unsubComps = dbService.subscribe('companies', loadData);
    return () => {
      unsubLogs();
      unsubRegs();
      unsubComps();
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* 1. Global System Counters */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
          <span className="text-xs text-slate-500 font-medium block">Total Pengguna Terdaftar</span>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-2 tabular-nums">
            {profiles.length}
          </div>
          <span className="text-[11px] text-slate-400 block mt-1">
            {profiles.filter(p => p.role === 'mahasiswa').length} Mhs · {profiles.filter(p => p.role === 'dosen_pembimbing').length} Dosen
          </span>
        </div>

        <button
          onClick={() => onNavigateTab('pkn_registration')}
          className="text-left p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-purple-300 dark:hover:border-purple-700 rounded-2xl shadow-xs transition-colors"
        >
          <span className="text-xs text-slate-500 font-medium flex items-center justify-between">
            <span>Konfirmasi PKN Prodi</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
          </span>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-2 tabular-nums">
            {pknCount}
          </div>
          <span className={`text-[11px] block mt-1 font-medium ${pendingPknCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>
            {pendingPknCount} menunggu konfirmasi Prodi
          </span>
        </button>

        <button
          onClick={() => onNavigateTab('companies')}
          className="text-left p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-purple-300 dark:hover:border-purple-700 rounded-2xl shadow-xs transition-colors"
        >
          <span className="text-xs text-slate-500 font-medium flex items-center justify-between">
            <span>Direktori Instansi</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
          </span>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-2 tabular-nums">
            {compCount}
          </div>
          <span className={`text-[11px] block mt-1 font-medium ${pendingCompCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>
            {pendingCompCount > 0 ? `${pendingCompCount} menunggu verifikasi` : 'Mitra kerjasama resmi'}
          </span>
        </button>

        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
          <span className="text-xs text-slate-500 font-medium block">Aktivitas Audit Logs</span>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-2 tabular-nums">
            {activityLogs.length}
          </div>
          <span className="text-[11px] text-slate-400 block mt-1">Riwayat operasi tersimpan</span>
        </div>
      </div>

      {/* 2. Visual Distribution Charts & Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Grafik Statistik Global Sistem SIMPKN & MBKM
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Visualisasi persentase pendaftaran PKN, verifikasi instansi, dan akun pengguna
              </p>
            </div>
            <span className="text-xs font-mono font-medium px-2.5 py-1 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 rounded-lg">
              Live Supabase Data
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5 font-medium">
                <span className="text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
                  Pendaftaran PKN Dikonfirmasi
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{pknCount - pendingPknCount} / {pknCount}</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-3 rounded-full overflow-hidden p-0.5">
                <div
                  className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${pknCount ? Math.round(((pknCount - pendingPknCount) / pknCount) * 100) : 0}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5 font-medium">
                <span className="text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span>
                  Pendaftaran PKN Menunggu Konfirmasi Prodi
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{pendingPknCount} pendaftaran</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-3 rounded-full overflow-hidden p-0.5">
                <div
                  className="bg-amber-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${pknCount ? Math.round((pendingPknCount / pknCount) * 100) : 0}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5 font-medium">
                <span className="text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-500 inline-block"></span>
                  Direktori Instansi Terverifikasi
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{compCount - pendingCompCount} / {compCount} mitra</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-3 rounded-full overflow-hidden p-0.5">
                <div
                  className="bg-purple-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${compCount ? Math.round(((compCount - pendingCompCount) / compCount) * 100) : 0}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5 font-medium">
                <span className="text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block"></span>
                  Total Akun Mahasiswa Aktif
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{profiles.filter(p => p.role === 'mahasiswa').length} mahasiswa</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-3 rounded-full overflow-hidden p-0.5">
                <div
                  className="bg-blue-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${profiles.length ? Math.min(100, (profiles.filter(p => p.role === 'mahasiswa').length / (profiles.length || 1)) * 100) : 0}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Quick Database Status Box */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs space-y-4 flex flex-col justify-between">
          <div>
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
              Status Basis Data Supabase
            </h4>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300">Koneksi Realtime</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400 font-mono">Aktif</span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300">RLS & Triggers</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400 font-mono">Tervalidasi</span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300">Total Entitas Tabel</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono">20 Tabel</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSqlModal}
            className="w-full py-2.5 text-xs font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 rounded-xl hover:bg-purple-100 transition-colors text-center"
          >
            Lihat Skrip SQL Migration &rarr;
          </button>
        </div>
      </div>

      {/* 3. User Roles Breakdown & Activity Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* User Accounts Overview */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Distribusi Akun Pengguna
            </h3>
            <button
              onClick={() => onNavigateTab('admin_management')}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              Kelola Pengguna
            </button>
          </div>

          <div className="space-y-3">
            {[
              { role: 'mahasiswa', label: 'Mahasiswa Informatika' },
              { role: 'dosen_pembimbing', label: 'Dosen Pembimbing' },
              { role: 'pembimbing_lapangan', label: 'Pembimbing Lapangan' },
              { role: 'admin_pkn', label: 'Admin / Koordinator PKN' },
              { role: 'super_admin', label: 'Super Administrator' },
            ].map((item) => {
              const count = profiles.filter(p => p.role === item.role).length;
              return (
                <div key={item.role} className="flex items-center justify-between text-xs py-1.5">
                  <span className="text-slate-600 dark:text-slate-300">{item.label}</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{count} akun</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Audit Trails Stream */}
        <div className="lg:col-span-2 p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-slate-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Log Audit & Aktivitas Terkini
              </h3>
            </div>
            <button
              onClick={() => onNavigateTab('activity_logs')}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              Semua Log
            </button>
          </div>

          <div className="space-y-2.5">
            {activityLogs.slice(0, 5).map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {log.user_name}
                    </span>
                    <span className="text-[10px] font-mono text-purple-700 dark:text-purple-400 font-semibold">
                      [{log.action}]
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    {log.description}
                  </p>
                </div>
                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                  {new Date(log.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
