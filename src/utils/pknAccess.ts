import { Company, PKNRegistration, RegistrationStatus } from '../types/database';

export type PelaksanaAccessCode =
  | 'unregistered'
  | 'draft'
  | 'pending_confirmation'
  | 'revision_required'
  | 'rejected'
  | 'confirmed'
  | 'cancelled'
  | 'invalid_company';

export interface PelaksanaAccessEvaluation {
  code: PelaksanaAccessCode;
  statusLabel: string;
  accessLabel: 'Aktif' | 'Terkunci';
  isUnlocked: boolean;
  registration: PKNRegistration | null;
  verifiedCompany: Company | null;
  reason: string;
}

export const PELAKSANA_TAB_IDS = new Set([
  'daily_logs',
  'guidance',
  'reports',
  'assessments',
]);

export function isStudentInRegistration(
  studentId: string | undefined,
  reg: PKNRegistration
): boolean {
  if (!studentId) return false;
  if (reg.student_id === studentId) return true;
  return (reg.group_members || []).some((m) => m.id === studentId);
}

export function getPrimaryStudentRegistration(
  studentId: string | undefined,
  registrations: PKNRegistration[],
  companies: Company[] = []
): PKNRegistration | null {
  if (!studentId) return null;
  const studentRegs = registrations.filter((r) => isStudentInRegistration(studentId, r));
  if (studentRegs.length === 0) return null;

  const scorePriority = (reg: PKNRegistration): number => {
    const companyValid = companies.some(
      (c) => c.id === reg.company_id && c.verification_status === 'verified' && c.is_active
    );
    if ((reg.status === 'approved' || reg.status === 'completed') && companyValid) return 100;
    if (reg.status === 'approved' || reg.status === 'completed') return 90;
    if (reg.status === 'submitted' || reg.status === 'under_review') return 80;
    if (reg.status === 'revision_required') return 70;
    if (reg.status === 'draft') return 60;
    if (reg.status === 'rejected') return 40;
    if (reg.status === 'cancelled') return 30;
    return 10;
  };

  return [...studentRegs].sort((a, b) => {
    const diff = scorePriority(b) - scorePriority(a);
    if (diff !== 0) return diff;
    return new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime();
  })[0];
}

export function getVerifiedDirectoryCompany(
  companyId: string | null | undefined,
  companies: Company[]
): Company | null {
  if (!companyId) return null;
  return (
    companies.find(
      (c) => c.id === companyId && c.verification_status === 'verified' && c.is_active
    ) || null
  );
}

export function getRegistrationStatusLabel(status?: RegistrationStatus | string | null): string {
  switch ((status || '').toLowerCase()) {
    case 'draft':
      return 'Draft Pendaftaran';
    case 'submitted':
    case 'under_review':
      return 'Menunggu Konfirmasi';
    case 'revision_required':
      return 'Perlu Perbaikan';
    case 'rejected':
      return 'Ditolak';
    case 'approved':
    case 'completed':
      return 'Dikonfirmasi';
    case 'cancelled':
      return 'Penempatan Dibatalkan';
    default:
      return 'Belum Mendaftar';
  }
}

export function evaluateStudentPKNAccess(
  studentId: string | undefined,
  registrations: PKNRegistration[],
  companies: Company[]
): PelaksanaAccessEvaluation {
  const reg = getPrimaryStudentRegistration(studentId, registrations, companies);

  if (!reg) {
    return {
      code: 'unregistered',
      statusLabel: 'Belum Mendaftar',
      accessLabel: 'Terkunci',
      isUnlocked: false,
      registration: null,
      verifiedCompany: null,
      reason: 'Anda belum mengisi dan mengirimkan formulir Pendaftaran PKN.',
    };
  }

  const verifiedCompany = getVerifiedDirectoryCompany(reg.company_id, companies);

  switch (reg.status) {
    case 'draft':
      return {
        code: 'draft',
        statusLabel: 'Draft Pendaftaran',
        accessLabel: 'Terkunci',
        isUnlocked: false,
        registration: reg,
        verifiedCompany,
        reason: 'Pendaftaran PKN masih tersimpan sebagai draf dan belum dikirimkan ke Superadmin Prodi.',
      };

    case 'submitted':
    case 'under_review':
      return {
        code: 'pending_confirmation',
        statusLabel: 'Menunggu Konfirmasi',
        accessLabel: 'Terkunci',
        isUnlocked: false,
        registration: reg,
        verifiedCompany,
        reason: 'Pendaftaran PKN Anda sedang diperiksa dan menunggu konfirmasi Superadmin Prodi.',
      };

    case 'revision_required':
      return {
        code: 'revision_required',
        statusLabel: 'Perlu Perbaikan',
        accessLabel: 'Terkunci',
        isUnlocked: false,
        registration: reg,
        verifiedCompany,
        reason: reg.admin_notes || 'Superadmin Prodi meminta perbaikan data/berkas pendaftaran PKN.',
      };

    case 'rejected':
      return {
        code: 'rejected',
        statusLabel: 'Ditolak',
        accessLabel: 'Terkunci',
        isUnlocked: false,
        registration: reg,
        verifiedCompany,
        reason: reg.rejection_reason || reg.admin_notes || 'Pendaftaran PKN ditolak oleh Superadmin Prodi.',
      };

    case 'cancelled':
      return {
        code: 'cancelled',
        statusLabel: 'Penempatan Dibatalkan',
        accessLabel: 'Terkunci',
        isUnlocked: false,
        registration: reg,
        verifiedCompany,
        reason: reg.admin_notes || 'Penempatan PKN Anda telah dibatalkan oleh Superadmin Prodi.',
      };

    case 'approved':
    case 'completed':
      if (!verifiedCompany) {
        return {
          code: 'invalid_company',
          statusLabel: 'Menunggu Validasi Instansi',
          accessLabel: 'Terkunci',
          isUnlocked: false,
          registration: reg,
          verifiedCompany: null,
          reason: 'Instansi penempatan belum terdaftar atau belum disetujui di Direktori Instansi.',
        };
      }

      return {
        code: 'confirmed',
        statusLabel: 'Dikonfirmasi',
        accessLabel: 'Aktif',
        isUnlocked: true,
        registration: reg,
        verifiedCompany,
        reason: 'Pendaftaran PKN dan penempatan instansi telah dikonfirmasi oleh Superadmin Prodi.',
      };

    default:
      return {
        code: 'unregistered',
        statusLabel: 'Belum Mendaftar',
        accessLabel: 'Terkunci',
        isUnlocked: false,
        registration: reg,
        verifiedCompany,
        reason: 'Status pendaftaran belum dikonfirmasi.',
      };
  }
}

export function formatConfirmedTimestamp(reg: PKNRegistration | null | undefined): string {
  const raw = reg?.confirmed_at || reg?.approved_at || reg?.updated_at;
  if (!raw) return '-';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
