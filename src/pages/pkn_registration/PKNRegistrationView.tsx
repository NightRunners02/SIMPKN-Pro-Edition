import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { dbService } from '../../services/db';
import {
  PKNRegistration,
  PKNRegistrationHistory,
  PKNGroupMember,
  Company,
  UserProfile
} from '../../types/database';
import {
  evaluateStudentPKNAccess,
  getVerifiedDirectoryCompany,
  isStudentInRegistration,
  formatConfirmedTimestamp
} from '../../utils/pknAccess';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Modal } from '../../components/common/Modal';
import { Pagination } from '../../components/common/Pagination';
import {
  Upload,
  Search,
  Filter,
  ExternalLink,
  Edit3,
  Users,
  UserPlus,
  X,
  FileText,
  Loader2,
  ShieldCheck,
  Building2,
  AlertCircle,
  CheckCircle2,
  History,
  Lock,
  ArrowRight,
  Ban,
  RotateCcw
} from 'lucide-react';

const MAX_GROUP_MEMBERS = 4;

interface PKNRegistrationViewProps {
  onNavigateTab?: (tab: string) => void;
}

export const PKNRegistrationView: React.FC<PKNRegistrationViewProps> = ({ onNavigateTab }) => {
  const { user, role } = useAuth();
  const { showToast } = useNotifications();

  const [registrations, setRegistrations] = useState<PKNRegistration[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [historyList, setHistoryList] = useState<PKNRegistrationHistory[]>([]);
  const [registeredStudents, setRegisteredStudents] = useState<UserProfile[]>([]);
  const [dosenList, setDosenList] = useState<UserProfile[]>([]);
  const [plList, setPlList] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 6;

  // Apply / Edit Registration Modal for Mahasiswa
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [editingReg, setEditingReg] = useState<PKNRegistration | null>(null);
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [startDate, setStartDate] = useState('2025-02-10');
  const [endDate, setEndDate] = useState('2025-05-10');
  const [notes, setNotes] = useState('');
  const [krsFile, setKrsFile] = useState<File | null>(null);
  const [acceptanceFile, setAcceptanceFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Group members picker state (max 4 members)
  const [selectedMembers, setSelectedMembers] = useState<PKNGroupMember[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [isMemberDropdownOpen, setIsMemberDropdownOpen] = useState(false);

  // Superadmin Prodi Confirmation & Placement Modal
  const [selectedReg, setSelectedReg] = useState<PKNRegistration | null>(null);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [adminNotes, setAdminNotes] = useState('');
  const [assignedLecturerId, setAssignedLecturerId] = useState('');
  const [assignedPlId, setAssignedPlId] = useState('');
  const [placementCompanyId, setPlacementCompanyId] = useState('');
  const [isProcessingDecision, setIsProcessingDecision] = useState(false);

  const [academicPeriodId, setAcademicPeriodId] = useState<string | null>(null);
  const [academicPeriodLabel, setAcademicPeriodLabel] = useState<string>('2024/2025 Genap');

  const isMahasiswa = role === 'mahasiswa';
  const isSuperAdmin = role === 'super_admin';

  const verifiedCompanies = companies.filter(
    (c) => c.is_active && c.verification_status === 'verified'
  );

  const loadData = async () => {
    const [allRegs, allComps, allProfiles, allPeriods, allHistory] = await Promise.all([
      dbService.getPKNRegistrations(),
      dbService.getCompanies(),
      dbService.getProfiles(),
      dbService.getAcademicPeriods(),
      dbService.getPKNRegistrationHistory(),
    ]);

    const activePeriod = allPeriods.find((p) => p.is_active) || allPeriods[0] || null;
    setAcademicPeriodId(activePeriod ? activePeriod.id : null);
    if (activePeriod) {
      setAcademicPeriodLabel(`${activePeriod.year} ${activePeriod.semester}`);
    }
    setRegistrations(allRegs);
    setCompanies(allComps);
    setHistoryList(allHistory);
    setRegisteredStudents(
      allProfiles.filter(
        (p) => p.role === 'mahasiswa' && p.is_active && p.id !== user?.id
      )
    );
    setDosenList(allProfiles.filter((p) => p.role === 'dosen_pembimbing' && p.is_active));
    setPlList(allProfiles.filter((p) => p.role === 'pembimbing_lapangan' && p.is_active));
    setLoading(false);
  };

  useEffect(() => {
    loadData();
    const unsubReg = dbService.subscribe('pkn_registrations', loadData);
    const unsubComp = dbService.subscribe('companies', loadData);
    const unsubHist = dbService.subscribe('pkn_registration_history', loadData);
    const unsubProfiles = dbService.subscribe('profiles', loadData);
    return () => {
      unsubReg();
      unsubComp();
      unsubHist();
      unsubProfiles();
    };
  }, [user?.id]);

  const studentAccess = isMahasiswa
    ? evaluateStudentPKNAccess(user?.id, registrations, companies)
    : null;

  const canCreateNewRegistration =
    isMahasiswa &&
    (!studentAccess?.registration ||
      studentAccess.registration.status === 'rejected' ||
      studentAccess.registration.status === 'cancelled');

  const handleCompanySelect = (compId: string) => {
    setSelectedCompanyId(compId);
    const comp = verifiedCompanies.find((c) => c.id === compId);
    if (comp) {
      setCompanyName(comp.name);
      setCompanyAddress(`${comp.address}, ${comp.city}`);
      setContactName(comp.email);
      setContactPhone(comp.phone);
    } else {
      setCompanyName('');
      setCompanyAddress('');
      setContactName('');
      setContactPhone('');
    }
  };

  const resetApplyForm = () => {
    setEditingReg(null);
    setSelectedCompanyId('');
    setCompanyName('');
    setCompanyAddress('');
    setContactName('');
    setContactPhone('');
    setStartDate('2025-02-10');
    setEndDate('2025-05-10');
    setNotes('');
    setKrsFile(null);
    setAcceptanceFile(null);
    setSelectedMembers([]);
    setMemberSearch('');
    setIsMemberDropdownOpen(false);
  };

  const openEditRegistrationModal = (reg: PKNRegistration) => {
    setEditingReg(reg);
    setSelectedCompanyId(reg.company_id || '');
    const dirComp = verifiedCompanies.find((c) => c.id === reg.company_id);
    setCompanyName(dirComp ? dirComp.name : reg.company_name);
    setCompanyAddress(dirComp ? `${dirComp.address}, ${dirComp.city}` : reg.company_address);
    setContactName(reg.contact_name);
    setContactPhone(reg.contact_phone);
    setStartDate(reg.start_date);
    setEndDate(reg.end_date);
    setNotes(reg.notes || '');
    setKrsFile(null);
    setAcceptanceFile(null);
    setSelectedMembers(reg.group_members || []);
    setMemberSearch('');
    setIsMemberDropdownOpen(false);
    setShowApplyModal(true);
  };

  const availableStudentCandidates = registeredStudents.filter((student) => {
    const alreadyAdded = selectedMembers.some((m) => m.id === student.id);
    if (alreadyAdded) return false;
    if (!memberSearch.trim()) return true;
    const q = memberSearch.trim().toLowerCase();
    return (
      student.full_name.toLowerCase().includes(q) ||
      student.identifier.toLowerCase().includes(q)
    );
  });

  const handleAddGroupMember = (student: UserProfile) => {
    if (selectedMembers.length >= MAX_GROUP_MEMBERS) {
      showToast(
        'warning',
        'Batas Anggota Tercapai',
        `Maksimal ${MAX_GROUP_MEMBERS} anggota kelompok PKN dapat ditambahkan.`
      );
      return;
    }

    if (selectedMembers.some((m) => m.id === student.id)) return;

    setSelectedMembers((prev) => [
      ...prev,
      {
        id: student.id,
        full_name: student.full_name,
        identifier: student.identifier,
        study_program: student.study_program,
        semester: student.semester,
        gpa: student.gpa,
      },
    ]);
    setMemberSearch('');
    setIsMemberDropdownOpen(false);
  };

  const handleRemoveGroupMember = (memberId: string) => {
    setSelectedMembers((prev) => prev.filter((m) => m.id !== memberId));
  };

  const submitRegistrationWithStatus = async (targetStatus: 'draft' | 'submitted') => {
    if (!user) return;

    const selectedDirectoryCompany = getVerifiedDirectoryCompany(selectedCompanyId, companies);

    if (targetStatus === 'submitted') {
      if (!selectedDirectoryCompany) {
        showToast(
          'error',
          'Instansi Wajib Dipilih',
          'Silakan pilih instansi yang terdaftar dan disetujui dari Direktori Instansi.'
        );
        return;
      }
      if (!contactPhone.trim()) {
        showToast('error', 'Nomor Kontak Wajib Diisi', 'Lengkapi nomor telepon/WhatsApp instansi.');
        return;
      }
      const hasExistingKrs = Boolean(editingReg?.krs_url || editingReg?.proposal_url);
      if (!krsFile && !hasExistingKrs) {
        showToast(
          'error',
          'Lampiran KRS Wajib Diunggah',
          'Silakan unggah scan lampiran KRS PKN Anda sebelum mengirim pendaftaran.'
        );
        return;
      }
    } else if (!selectedDirectoryCompany && !companyName.trim()) {
      showToast(
        'error',
        'Pilih Instansi',
        'Pilih instansi tujuan dari Direktori Instansi terlebih dahulu sebelum menyimpan draf.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      let krsUrl = editingReg?.krs_url || editingReg?.proposal_url;
      let acceptanceUrl = editingReg?.acceptance_letter_url;

      if (krsFile) {
        krsUrl = await dbService.uploadFile(
          'pkn-requirements',
          `krs/${user.identifier}_${Date.now()}_${krsFile.name}`,
          krsFile
        );
      }
      if (acceptanceFile) {
        acceptanceUrl = await dbService.uploadFile(
          'pkn-requirements',
          `acceptance/${user.identifier}_${Date.now()}_${acceptanceFile.name}`,
          acceptanceFile
        );
      }

      const resolvedCompanyName = selectedDirectoryCompany
        ? selectedDirectoryCompany.name
        : companyName.trim();
      const resolvedCompanyAddress = selectedDirectoryCompany
        ? `${selectedDirectoryCompany.address}, ${selectedDirectoryCompany.city}`
        : companyAddress.trim();

      let savedReg: PKNRegistration;

      if (editingReg) {
        savedReg = await dbService.resubmitPKNRegistration(
          editingReg.id,
          {
            company_id: selectedDirectoryCompany ? selectedDirectoryCompany.id : null,
            company_name: resolvedCompanyName,
            company_address: resolvedCompanyAddress,
            contact_name: contactName.trim(),
            contact_phone: contactPhone.trim(),
            start_date: startDate,
            end_date: endDate,
            period_label: academicPeriodLabel,
            krs_url: krsUrl,
            acceptance_letter_url: acceptanceUrl,
            group_members: selectedMembers,
            notes: notes.trim(),
            status: targetStatus,
          },
          user
        );
      } else {
        savedReg = await dbService.createPKNRegistration(
          {
            student_id: user.id,
            student_name: user.full_name,
            student_nim: user.identifier,
            student_gpa: user.gpa || 3.75,
            student_semester: user.semester || 7,
            academic_period_id: academicPeriodId,
            period_label: academicPeriodLabel,
            company_id: selectedDirectoryCompany ? selectedDirectoryCompany.id : null,
            company_name: resolvedCompanyName,
            company_address: resolvedCompanyAddress,
            contact_name: contactName.trim(),
            contact_phone: contactPhone.trim(),
            start_date: startDate,
            end_date: endDate,
            krs_url: krsUrl,
            acceptance_letter_url: acceptanceUrl,
            group_members: selectedMembers,
            notes: notes.trim(),
            status: targetStatus,
            submitted_at: new Date().toISOString(),
          },
          user
        );
      }

      if (targetStatus === 'submitted' && selectedMembers.length > 0) {
        await Promise.all(
          selectedMembers.map((member) =>
            dbService.createNotification({
              user_id: member.id,
              title: 'Anda Ditambahkan ke Kelompok PKN',
              message: `${user.full_name} (${user.identifier}) mendaftarkan Anda sebagai anggota kelompok PKN di ${resolvedCompanyName}.`,
              type: 'info',
              action_url: '/pkn_registration',
            })
          )
        );
      }

      await dbService.logActivity(
        user.id,
        user.full_name,
        user.role,
        targetStatus === 'draft' ? 'SAVE_PKN_DRAFT' : 'SUBMIT_PKN_REGISTRATION',
        'pkn_registration',
        savedReg.id,
        targetStatus === 'draft'
          ? `Mahasiswa menyimpan draf pendaftaran PKN di ${resolvedCompanyName}`
          : `Mahasiswa mengirimkan pendaftaran PKN di ${resolvedCompanyName}`
      );

      showToast(
        'success',
        targetStatus === 'draft' ? 'Draf Tersimpan' : 'Pendaftaran Berhasil Dikirim',
        targetStatus === 'draft'
          ? 'Draf pendaftaran PKN tersimpan. Kirimkan formulir agar dapat dikonfirmasi Superadmin Prodi.'
          : 'Pendaftaran PKN berstatus Menunggu Konfirmasi Superadmin Prodi.'
      );
      resetApplyForm();
      setShowApplyModal(false);
      loadData();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan sistem saat mengirim pendaftaran.';
      showToast('error', 'Gagal Memproses Pendaftaran', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSuperAdminDecision = async (
    action: 'CONFIRMED' | 'REJECTED' | 'REVISION_REQUIRED' | 'CANCELLED' | 'PLACEMENT_CHANGED'
  ) => {
    if (!selectedReg || !user) return;
    if (!isSuperAdmin) {
      showToast(
        'error',
        'Akses Terbatas',
        'Hanya Superadmin Prodi yang berwenang melakukan konfirmasi dan pengelolaan penempatan PKN.'
      );
      return;
    }

    setIsProcessingDecision(true);
    try {
      await dbService.processPKNDecision({
        registrationId: selectedReg.id,
        action,
        actor: user,
        companyId: placementCompanyId || selectedReg.company_id,
        lecturerId: assignedLecturerId || null,
        fieldSupervisorId: assignedPlId || null,
        notes: adminNotes,
      });

      const toastTitleMap: Record<typeof action, string> = {
        CONFIRMED: 'Pendaftaran Dikonfirmasi',
        REJECTED: 'Pendaftaran Ditolak',
        REVISION_REQUIRED: 'Permintaan Perbaikan Dikirim',
        CANCELLED: 'Penempatan Dibatalkan',
        PLACEMENT_CHANGED: 'Penempatan Instansi Diperbarui',
      };

      showToast(
        'success',
        toastTitleMap[action],
        action === 'CONFIRMED'
          ? 'Akses Pelaksana PKN mahasiswa kini aktif secara otomatis.'
          : 'Perubahan status & riwayat konfirmasi telah disimpan ke Supabase.'
      );
      setShowVerifyModal(false);
      loadData();
    } catch (err) {
      showToast(
        'error',
        'Gagal Memproses Keputusan',
        err instanceof Error ? err.message : 'Terjadi kendala saat menyimpan keputusan.'
      );
    } finally {
      setIsProcessingDecision(false);
    }
  };

  // Filter registrations
  const displayedRegistrations = registrations.filter((r) => {
    if (isMahasiswa && !isStudentInRegistration(user?.id, r)) return false;
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      const memberMatch = (r.group_members || []).some(
        (m) =>
          m.full_name.toLowerCase().includes(q) ||
          m.identifier.toLowerCase().includes(q)
      );
      return (
        r.student_name.toLowerCase().includes(q) ||
        r.student_nim.toLowerCase().includes(q) ||
        r.company_name.toLowerCase().includes(q) ||
        memberMatch
      );
    }
    return true;
  });

  const totalPages = Math.ceil(displayedRegistrations.length / pageSize);
  const pagedList = displayedRegistrations.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const selectedRegVerifiedCompany = selectedReg
    ? getVerifiedDirectoryCompany(placementCompanyId || selectedReg.company_id, companies)
    : null;
  const selectedRegHistory = selectedReg
    ? historyList.filter((h) => h.registration_id === selectedReg.id)
    : [];
  const isSelectedRegConfirmed =
    selectedReg?.status === 'approved' || selectedReg?.status === 'completed';

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {isMahasiswa
              ? 'Status & Pendaftaran PKN Mahasiswa'
              : 'Verifikasi Pendaftaran & Konfirmasi Penempatan PKN'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isMahasiswa
              ? 'Pilih instansi resmi dari Direktori Instansi, unggah scan lampiran KRS, dan pantau konfirmasi Superadmin Prodi'
              : 'Validasi berkas mahasiswa, kesesuaian Direktori Instansi, penugasan dosen, dan konfirmasi akses Pelaksana PKN'}
          </p>
        </div>

        {canCreateNewRegistration && (
          <button
            type="button"
            onClick={() => {
              resetApplyForm();
              setShowApplyModal(true);
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-xl transition-colors flex items-center gap-2 shadow-xs whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            <span>Isi Formulir Pendaftaran PKN</span>
          </button>
        )}
      </div>

      {/* Mahasiswa Live Status Summary Banner */}
      {isMahasiswa && studentAccess && (
        <div
          className={`p-5 bg-white dark:bg-slate-900 border rounded-2xl shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
            studentAccess.isUnlocked
              ? 'border-emerald-200 dark:border-emerald-800/70'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex items-start gap-3.5">
            <div
              className={`p-2.5 rounded-xl shrink-0 ${
                studentAccess.isUnlocked
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {studentAccess.isUnlocked ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  Status Pendaftaran: {studentAccess.statusLabel}
                </span>
                <span className="text-slate-400">·</span>
                <span
                  className={`font-mono text-[11px] font-semibold ${
                    studentAccess.isUnlocked
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  Akses Pelaksana PKN: {studentAccess.accessLabel}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {studentAccess.reason}
              </p>
              {studentAccess.isUnlocked && studentAccess.registration && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span>Instansi: {studentAccess.verifiedCompany?.name}</span>
                  <span>Periode: {studentAccess.registration.start_date} s/d {studentAccess.registration.end_date}</span>
                  <span>Dosen: {studentAccess.registration.lecturer_name || '-'}</span>
                  <span>Dikonfirmasi: {formatConfirmedTimestamp(studentAccess.registration)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {studentAccess.registration &&
              (studentAccess.registration.status === 'draft' ||
                studentAccess.registration.status === 'revision_required') &&
              studentAccess.registration.student_id === user?.id && (
                <button
                  type="button"
                  onClick={() => openEditRegistrationModal(studentAccess.registration!)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-xl hover:bg-slate-800 transition-colors flex items-center gap-2"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {studentAccess.registration.status === 'draft'
                      ? 'Lanjutkan & Kirim Pendaftaran'
                      : 'Perbaiki & Kirim Ulang'}
                  </span>
                </button>
              )}

            {studentAccess.isUnlocked && onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('daily_logs')}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors flex items-center gap-2"
              >
                <span>Buka Pelaksana PKN</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-xs">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Cari mahasiswa, anggota, NIM, atau instansi..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
          >
            <option value="all">Semua Status</option>
            <option value="draft">Draft Pendaftaran</option>
            <option value="submitted">Menunggu Konfirmasi</option>
            <option value="under_review">Sedang Diperiksa</option>
            <option value="revision_required">Perlu Perbaikan</option>
            <option value="approved">Dikonfirmasi</option>
            <option value="rejected">Ditolak</option>
            <option value="cancelled">Penempatan Dibatalkan</option>
          </select>
        </div>
      </div>

      {/* Registrations List Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-400">
            Memuat data pendaftaran PKN dari Supabase...
          </div>
        ) : pagedList.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400">
            Belum ada data pendaftaran PKN yang sesuai kriteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Mahasiswa & Kelompok</th>
                  <th className="py-3 px-4 font-semibold">Instansi (Direktori)</th>
                  <th className="py-3 px-4 font-semibold">Periode & Lampiran</th>
                  <th className="py-3 px-4 font-semibold">Dosen Pembimbing</th>
                  <th className="py-3 px-4 font-semibold">Status Konfirmasi</th>
                  <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {pagedList.map((reg) => {
                  const members = reg.group_members || [];
                  const krsDocUrl = reg.krs_url || reg.proposal_url;
                  const dirCompany = getVerifiedDirectoryCompany(reg.company_id, companies);
                  return (
                    <tr
                      key={reg.id}
                      className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                          {reg.student_name}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-400 block">
                          NIM {reg.student_nim} · IPK {reg.student_gpa}
                        </span>
                        {members.length > 0 && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
                            Kelompok ({members.length} anggota):{' '}
                            {members.map((m) => m.full_name).join(', ')}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-medium text-slate-800 dark:text-slate-200 block">
                          {dirCompany ? dirCompany.name : reg.company_name}
                        </span>
                        <span className="text-[11px] text-slate-400 block truncate max-w-xs">
                          {reg.company_address}
                        </span>
                        <span
                          className={`text-[10px] font-mono block mt-0.5 ${
                            dirCompany
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {dirCompany
                            ? 'Terdaftar & Disetujui di Direktori'
                            : 'Menunggu Validasi Direktori Instansi'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 block">
                          {reg.start_date} s/d {reg.end_date}
                        </span>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          {krsDocUrl && (
                            <a
                              href={krsDocUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 dark:text-red-400 hover:underline"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Lampiran KRS</span>
                            </a>
                          )}
                          {reg.acceptance_letter_url && (
                            <a
                              href={reg.acceptance_letter_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:underline"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Surat Balasan</span>
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                        {reg.lecturer_name || (
                          <span className="text-amber-600 dark:text-amber-400 font-medium">
                            Belum Ditugaskan
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={reg.status} context="registration" />
                        {(reg.confirmed_at || reg.approved_at) &&
                          (reg.status === 'approved' || reg.status === 'completed') && (
                            <span className="block text-[10px] font-mono tabular-nums text-slate-400 mt-0.5">
                              {formatConfirmedTimestamp(reg)}
                            </span>
                          )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isMahasiswa &&
                            (reg.status === 'draft' || reg.status === 'revision_required') &&
                            reg.student_id === user?.id && (
                              <button
                                type="button"
                                onClick={() => openEditRegistrationModal(reg)}
                                className="px-3 py-1.5 text-[11px] font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors"
                              >
                                {reg.status === 'draft' ? 'Lanjutkan' : 'Perbaiki'}
                              </button>
                            )}

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReg(reg);
                              setAdminNotes(reg.admin_notes || '');
                              setAssignedLecturerId(reg.lecturer_id || '');
                              setAssignedPlId(reg.field_supervisor_id || '');
                              setPlacementCompanyId(reg.company_id || '');
                              setShowVerifyModal(true);
                            }}
                            className="px-3 py-1.5 text-[11px] font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>
                              {isSuperAdmin
                                ? reg.status === 'approved' || reg.status === 'completed'
                                  ? 'Kelola Penempatan'
                                  : 'Konfirmasi Prodi'
                                : 'Detail & Riwayat'}
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="p-4 border-t border-slate-100 dark:border-slate-800">
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={displayedRegistrations.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
          />
        </div>
      </div>

      {/* Modal 1: Formulir Pendaftaran PKN Mahasiswa */}
      <Modal
        isOpen={showApplyModal}
        onClose={() => setShowApplyModal(false)}
        title={
          editingReg
            ? 'Perbarui Formulir Pendaftaran PKN'
            : 'Formulir Pendaftaran PKN Mahasiswa'
        }
        subtitle="Pilih instansi yang telah disetujui di Direktori Instansi dan lampirkan scan KRS PKN"
        maxWidth="2xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitRegistrationWithStatus('submitted');
          }}
          className="space-y-4"
        >
          <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between text-xs">
            <div>
              <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                {user?.full_name} (Pengaju / Ketua Kelompok)
              </span>
              <span className="text-slate-500 font-mono tabular-nums">
                NIM {user?.identifier} · IPK {user?.gpa || '3.75'}
              </span>
            </div>
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold font-mono">
              {academicPeriodLabel}
            </span>
          </div>

          {/* Anggota Kelompok PKN (Maks. 4 Anggota) */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/30 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Anggota Kelompok PKN (Maks. {MAX_GROUP_MEMBERS} Anggota)
                </span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {selectedMembers.length}/{MAX_GROUP_MEMBERS} anggota dipilih
              </span>
            </div>

            <div className="relative">
              <div className="relative">
                <UserPlus className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={memberSearch}
                  disabled={selectedMembers.length >= MAX_GROUP_MEMBERS}
                  onFocus={() => setIsMemberDropdownOpen(true)}
                  onChange={(e) => {
                    setMemberSearch(e.target.value);
                    setIsMemberDropdownOpen(true);
                  }}
                  placeholder={
                    selectedMembers.length >= MAX_GROUP_MEMBERS
                      ? `Batas maksimal ${MAX_GROUP_MEMBERS} anggota kelompok telah tercapai`
                      : 'Cari dan pilih nama atau NIM mahasiswa terdaftar...'
                  }
                  className="w-full pl-9 pr-20 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 disabled:opacity-60 disabled:cursor-not-allowed focus:outline-hidden focus:ring-2 focus:ring-red-700"
                />
                {selectedMembers.length < MAX_GROUP_MEMBERS && (
                  <button
                    type="button"
                    onClick={() => setIsMemberDropdownOpen((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                  >
                    {isMemberDropdownOpen ? 'Tutup' : 'Pilih Nama'}
                  </button>
                )}
              </div>

              {isMemberDropdownOpen && selectedMembers.length < MAX_GROUP_MEMBERS && (
                <div className="mt-1.5 max-h-44 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-md divide-y divide-slate-100 dark:divide-slate-800">
                  {availableStudentCandidates.length === 0 ? (
                    <div className="px-3.5 py-3 text-[11px] text-slate-400">
                      {registeredStudents.length === 0
                        ? 'Belum ada akun mahasiswa lain yang terdaftar di sistem.'
                        : 'Tidak ada mahasiswa yang cocok atau semua sudah dipilih.'}
                    </div>
                  ) : (
                    availableStudentCandidates.map((student) => (
                      <button
                        key={student.id}
                        type="button"
                        onClick={() => handleAddGroupMember(student)}
                        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors"
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 block truncate">
                            {student.full_name}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            NIM {student.identifier} · Semester {student.semester || '-'}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-red-700 dark:text-red-400 shrink-0">
                          + Tambah
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {selectedMembers.length > 0 && (
              <div className="space-y-2 pt-1">
                {selectedMembers.map((member, index) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 block truncate">
                        {index + 1}. {member.full_name}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        NIM {member.identifier}
                        {member.study_program ? ` · ${member.study_program}` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveGroupMember(member.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                      title={`Hapus ${member.full_name}`}
                      aria-label={`Hapus ${member.full_name} dari kelompok`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pemilihan Instansi Wajib dari Direktori Instansi */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-red-700 dark:text-red-400" />
                <span>Instansi Tujuan dari Direktori Instansi *</span>
              </label>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => {
                    setShowApplyModal(false);
                    onNavigateTab('companies');
                  }}
                  className="text-[11px] font-semibold text-red-700 dark:text-red-400 hover:underline"
                >
                  Instansi belum terdaftar? Ajukan di Direktori &rarr;
                </button>
              )}
            </div>

            <select
              value={selectedCompanyId}
              onChange={(e) => handleCompanySelect(e.target.value)}
              required
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            >
              <option value="">-- Pilih Instansi Resmi Terdaftar & Disetujui --</option>
              {verifiedCompanies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.city})
                </option>
              ))}
            </select>

            {selectedCompanyId && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700/70">
                <div>
                  <span className="text-[11px] text-slate-400 block">Nama Instansi (Terkunci Direktori)</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{companyName}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Alamat Kantor</span>
                  <span className="text-slate-700 dark:text-slate-300">{companyAddress}</span>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                PIC / Kontak Instansi
              </label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Nama HRD atau Manajer Unit"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                No. Telepon / WhatsApp Instansi *
              </label>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="0341-xxx atau 0812xxx"
                required
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Tanggal Mulai PKN
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Tanggal Selesai PKN
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Scan Lampiran KRS PKN (PDF / JPG / PNG) *
              </label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={(e) => setKrsFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 dark:file:bg-slate-800 file:text-slate-700 dark:file:text-slate-200 hover:file:bg-slate-200"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                {krsFile
                  ? `Terpilih: ${krsFile.name}`
                  : editingReg?.krs_url || editingReg?.proposal_url
                  ? 'Lampiran KRS sudah tersimpan (unggah ulang jika ingin mengganti).'
                  : 'Wajib unggah bukti KRS mata kuliah PKN yang telah disetujui.'}
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Surat Penerimaan Instansi (PDF / Gambar)
              </label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={(e) => setAcceptanceFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 dark:file:bg-slate-800 file:text-slate-700 dark:file:text-slate-200 hover:file:bg-slate-200"
              />
              {acceptanceFile && (
                <p className="text-[11px] text-slate-400 mt-1">
                  Terpilih: {acceptanceFile.name}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Rencana Aktivitas & Catatan Tambahan
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Deskripsikan divisi, fokus tugas, atau teknologi yang akan dikembangkan..."
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowApplyModal(false)}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => submitRegistrationWithStatus('draft')}
              className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-xl disabled:opacity-50"
            >
              Simpan Draft Pendaftaran
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-xl shadow-xs disabled:opacity-50"
            >
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSubmitting ? 'Mengirim...' : 'Kirim Pendaftaran PKN'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Detail, Konfirmasi Superadmin Prodi & Riwayat */}
      <Modal
        isOpen={showVerifyModal}
        onClose={() => setShowVerifyModal(false)}
        title={
          isSuperAdmin
            ? 'Konfirmasi Pendaftaran & Penempatan PKN (Superadmin Prodi)'
            : 'Detail Pendaftaran & Riwayat Konfirmasi'
        }
        subtitle={`Mahasiswa: ${selectedReg?.student_name} (${selectedReg?.student_nim})`}
        maxWidth="2xl"
      >
        {selectedReg && (
          <div className="space-y-4">
            {/* Ringkasan Pendaftaran */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/70 dark:border-slate-700/70 text-xs space-y-2.5">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-slate-500">Status Saat Ini:</span>
                <StatusBadge status={selectedReg.status} context="registration" />
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-slate-500">Instansi Tujuan:</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">
                  {selectedReg.company_name}
                </span>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-slate-500">Periode Pelaksanaan:</span>
                <span className="font-mono tabular-nums">
                  {selectedReg.start_date} s/d {selectedReg.end_date}
                </span>
              </div>
              {selectedReg.confirmed_at && (
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="text-slate-500">Dikonfirmasi Pada:</span>
                  <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatConfirmedTimestamp(selectedReg)}
                    {selectedReg.confirmed_by_name ? ` · ${selectedReg.confirmed_by_name}` : ''}
                  </span>
                </div>
              )}

              {/* Validasi Direktori Instansi */}
              <div
                className={`p-3 rounded-xl border flex items-start gap-2 ${
                  selectedRegVerifiedCompany
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                    : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
                }`}
              >
                {selectedRegVerifiedCompany ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div>
                  <span className="font-semibold block">
                    {selectedRegVerifiedCompany
                      ? 'Validasi Direktori Instansi: Disetujui & Aktif'
                      : 'Validasi Direktori Instansi: Belum Valid / Belum Disetujui'}
                  </span>
                  <span className="text-[11px] opacity-90">
                    {selectedRegVerifiedCompany
                      ? `${selectedRegVerifiedCompany.name} · ${selectedRegVerifiedCompany.address}, ${selectedRegVerifiedCompany.city}`
                      : 'Pendaftaran tidak dapat dikonfirmasi sampai instansi terdaftar dan disetujui di Direktori Instansi.'}
                  </span>
                </div>
              </div>

              {selectedReg.group_members && selectedReg.group_members.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700/70">
                  <span className="text-slate-500 block mb-1">
                    Anggota Kelompok ({selectedReg.group_members.length} orang):
                  </span>
                  <ul className="space-y-1 text-slate-800 dark:text-slate-200">
                    {selectedReg.group_members.map((m, idx) => (
                      <li key={m.id} className="font-mono text-[11px]">
                        {idx + 1}. {m.full_name} (NIM {m.identifier})
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 dark:border-slate-700/70 flex flex-wrap items-center gap-3">
                {(selectedReg.krs_url || selectedReg.proposal_url) && (
                  <a
                    href={selectedReg.krs_url || selectedReg.proposal_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400 hover:underline"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Buka Scan Lampiran KRS PKN</span>
                  </a>
                )}
                {selectedReg.acceptance_letter_url && (
                  <a
                    href={selectedReg.acceptance_letter_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka Surat Penerimaan</span>
                  </a>
                )}
              </div>
            </div>

            {/* Kontrol Khusus Superadmin Prodi */}
            {isSuperAdmin ? (
              <div className="space-y-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700/80">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Instansi Penempatan (Direktori Instansi Terverifikasi) *
                  </label>
                  <select
                    value={placementCompanyId}
                    onChange={(e) => setPlacementCompanyId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
                  >
                    <option value="">-- Pilih Instansi Terverifikasi --</option>
                    {verifiedCompanies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.city})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Dosen Pembimbing Akademik *
                    </label>
                    <select
                      value={assignedLecturerId}
                      onChange={(e) => setAssignedLecturerId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
                    >
                      <option value="">-- Pilih Dosen Pembimbing --</option>
                      {dosenList.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.full_name} (NIDN: {d.identifier})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Pembimbing Lapangan (Opsional)
                    </label>
                    <select
                      value={assignedPlId}
                      onChange={(e) => setAssignedPlId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
                    >
                      <option value="">-- Pilih Pembimbing Lapangan --</option>
                      {plList.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.full_name} ({pl.company_name || 'Mitra'})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Catatan / Alasan Keputusan Superadmin Prodi
                  </label>
                  <textarea
                    rows={3}
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    placeholder="Wajib diisi saat menolak pendaftaran, meminta perbaikan, membatalkan penempatan, atau mengubah instansi penempatan..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  {!isSelectedRegConfirmed ? (
                    <>
                      <button
                        type="button"
                        disabled={isProcessingDecision}
                        onClick={() => handleSuperAdminDecision('REJECTED')}
                        className="px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl hover:bg-rose-100 disabled:opacity-50"
                      >
                        Tolak Pendaftaran
                      </button>
                      <button
                        type="button"
                        disabled={isProcessingDecision}
                        onClick={() => handleSuperAdminDecision('REVISION_REQUIRED')}
                        className="px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl hover:bg-amber-100 disabled:opacity-50"
                      >
                        Minta Perbaikan
                      </button>
                      <button
                        type="button"
                        disabled={isProcessingDecision || !selectedRegVerifiedCompany}
                        onClick={() => handleSuperAdminDecision('CONFIRMED')}
                        className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl shadow-xs disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                      >
                        {isProcessingDecision && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Konfirmasi Pendaftaran</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isProcessingDecision}
                        onClick={() => handleSuperAdminDecision('CANCELLED')}
                        className="px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl hover:bg-rose-100 disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Batalkan Penempatan</span>
                      </button>
                      <button
                        type="button"
                        disabled={isProcessingDecision || !selectedRegVerifiedCompany}
                        onClick={() => handleSuperAdminDecision('PLACEMENT_CHANGED')}
                        className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-xl hover:bg-slate-800 shadow-xs disabled:opacity-50"
                      >
                        Simpan Perubahan Penempatan
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              !isMahasiswa && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                  Konfirmasi pendaftaran, penolakan, permintaan perbaikan, dan perubahan penempatan instansi hanya dapat dilakukan oleh akun Superadmin Prodi.
                </div>
              )
            )}

            {/* Riwayat Konfirmasi & Perubahan Penempatan */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                <History className="w-4 h-4 text-slate-400" />
                <span>Riwayat Konfirmasi & Penempatan</span>
              </div>
              {selectedRegHistory.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Belum ada catatan riwayat konfirmasi tambahan untuk pendaftaran ini.
                </p>
              ) : (
                <div className="max-h-44 overflow-y-auto space-y-2 pr-1">
                  {selectedRegHistory.map((h) => (
                    <div
                      key={h.id}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 text-[11px] space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                          {h.action}
                        </span>
                        <span className="font-mono tabular-nums text-slate-400">
                          {new Date(h.created_at).toLocaleString('id-ID')}
                        </span>
                      </div>
                      {h.new_company_name && (
                        <span className="text-slate-600 dark:text-slate-300 block">
                          Instansi: {h.previous_company_name && h.previous_company_name !== h.new_company_name ? `${h.previous_company_name} -> ${h.new_company_name}` : h.new_company_name}
                        </span>
                      )}
                      {h.notes && (
                        <p className="text-slate-500 dark:text-slate-400">{h.notes}</p>
                      )}
                      {h.acted_by_name && (
                        <span className="text-[10px] font-mono text-slate-400 block">
                          Petugas: {h.acted_by_name} ({h.acted_by_role})
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
