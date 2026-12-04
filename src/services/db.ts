import { supabase } from '../lib/supabase';
import {
  UserProfile,
  AcademicPeriod,
  Company,
  PKNRegistration,
  PKNRegistrationHistory,
  PKNHistoryAction,
  PKNGroupMember,
  MBKMProgram,
  MBKMRegistration,
  DailyLog,
  GuidanceSession,
  PKNReport,
  AssessmentComponent,
  Assessment,
  CourseConversion,
  Certificate,
  AppNotification,
  Announcement,
  ActivityLog,
  SystemSettings
} from '../types/database';
import {
  DEFAULT_FAVICON_URL,
  getCachedFaviconUrl,
  setCachedFaviconUrl
} from '../utils/favicon';
import {
  getPrimaryStudentRegistration,
  getVerifiedDirectoryCompany,
  isStudentInRegistration
} from '../utils/pknAccess';

const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  id: 'primary',
  app_name: 'SIMPKN - Sistem Informasi PKN & MBKM Informatika UMM',
  university_name: 'Universitas Muhammadiyah Malang',
  faculty_name: 'Fakultas Teknik',
  study_program: 'Program Studi Informatika',
  current_academic_year: '2024/2025',
  current_semester: 'Genap',
  pkn_min_sks: 80,
  pkn_min_gpa: 2.50,
  dosen_weight: 50,
  field_supervisor_weight: 50,
  head_of_program_name: 'Ir. Galih Wasis Wicaksono, S.Kom., M.Cs.',
  head_of_program_nip: '10814100523PNS',
  contact_email: 'informatika@umm.ac.id',
  favicon_url: DEFAULT_FAVICON_URL,
};

class DatabaseService {
  private listeners: Map<string, Set<() => void>> = new Map();
  private realtimeChannel: ReturnType<typeof supabase.channel> | null = null;

  public generateId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  constructor() {
    this.setupRealtimeSync();
  }

  public subscribe(table: string, callback: () => void): () => void {
    if (!this.listeners.has(table)) {
      this.listeners.set(table, new Set());
    }
    this.listeners.get(table)!.add(callback);
    return () => {
      this.listeners.get(table)?.delete(callback);
    };
  }

  private notify(table: string) {
    this.listeners.get(table)?.forEach(cb => {
      try {
        cb();
      } catch (err) {
        console.error('Subscriber notification error:', err);
      }
    });
  }

  private setupRealtimeSync() {
    try {
      if (this.realtimeChannel) {
        supabase.removeChannel(this.realtimeChannel);
      }

      this.realtimeChannel = supabase
        .channel('simpkn_realtime_sync')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public' },
          (payload) => {
            if (payload.table) {
              this.notify(payload.table);
            }
          }
        )
        .subscribe();
    } catch (err) {
      console.warn('Realtime subscription initialisation:', err);
    }
  }

  // --- ACTIVITY AUDIT LOG ---
  public async logActivity(
    userId: string,
    userName: string,
    role: string,
    action: string,
    entityType: string,
    entityId: string,
    description: string
  ) {
    const log: ActivityLog = {
      id: this.generateId(),
      user_id: userId,
      user_name: userName,
      role,
      action,
      entity_type: entityType,
      entity_id: entityId,
      description,
      created_at: new Date().toISOString()
    };

    const { error } = await supabase.from('activity_logs').insert([log]);
    if (error) {
      console.error('Supabase logActivity error:', error.message);
      return;
    }
    this.notify('activity_logs');
  }

  // --- PASSWORD CRYPTO & REALTIME SUPABASE CREDENTIALS ---
  public async hashPassword(identifier: string, plainPassword: string): Promise<string> {
    const normalized = `${identifier.trim().toLowerCase()}::${plainPassword}::simpkn_umm`;
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(normalized);
      const buffer = await crypto.subtle.digest('SHA-256', encoded);
      const hex = Array.from(new Uint8Array(buffer))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
      return `sha256:${hex}`;
    }
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < normalized.length; i++) {
      const ch = normalized.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    const hexFallback = ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).repeat(4);
    return `sha256:${hexFallback}`;
  }

  private toCompactPasswordToken(fullHash: string): string {
    return `pwd:${fullHash.replace('sha256:', '').slice(0, 32)}`;
  }

  public async setUserPassword(userId: string, identifier: string, plainPassword: string): Promise<boolean> {
    const fullHash = await this.hashPassword(identifier, plainPassword);
    const compactToken = this.toCompactPasswordToken(fullHash);
    let savedToSupabase = false;

    const { error: profileErr } = await supabase
      .from('profiles')
      .update({ password_hash: fullHash, updated_at: new Date().toISOString() })
      .eq('id', userId);
    if (!profileErr) {
      savedToSupabase = true;
    }

    await supabase.from('user_roles').delete().eq('user_id', userId).like('role', 'pwd:%');
    const { error: credErr } = await supabase
      .from('user_roles')
      .insert([{ id: this.generateId(), user_id: userId, role: compactToken }]);
    if (!credErr) {
      savedToSupabase = true;
    }

    if (savedToSupabase) {
      this.notify('profiles');
    }
    return savedToSupabase;
  }

  public async verifyUserPassword(profile: UserProfile, plainPassword: string): Promise<boolean> {
    if (!plainPassword) return false;
    const fullHash = await this.hashPassword(profile.identifier, plainPassword);
    const compactToken = this.toCompactPasswordToken(fullHash);

    const directStored = profile.password_hash || (profile as unknown as { password?: string }).password;
    if (directStored) {
      if (directStored.startsWith('sha256:')) {
        return directStored === fullHash;
      }
      return directStored === plainPassword;
    }

    const { data, error } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', profile.id)
      .like('role', 'pwd:%')
      .order('granted_at', { ascending: false })
      .limit(1);

    if (!error && data && data.length > 0) {
      return data[0].role === compactToken;
    }

    return false;
  }

  // --- ACADEMIC PERIODS ---
  async getAcademicPeriods(): Promise<AcademicPeriod[]> {
    const { data, error } = await supabase
      .from('academic_periods')
      .select('*')
      .order('start_date', { ascending: false });
    if (error) {
      console.error('Supabase getAcademicPeriods error:', error.message);
      return [];
    }
    return (data || []) as AcademicPeriod[];
  }

  // --- PROFILES / USERS ---
  async getProfiles(): Promise<UserProfile[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      console.error('Supabase getProfiles error:', error.message);
      return [];
    }
    return (data || []) as UserProfile[];
  }

  async getProfileById(id: string): Promise<UserProfile | null> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      console.error('Supabase getProfileById error:', error.message);
      return null;
    }
    return (data as UserProfile) || null;
  }

  async getProfileByIdentifier(identifier: string): Promise<UserProfile | null> {
    const trimmed = identifier.trim();
    if (!trimmed) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .ilike('identifier', trimmed)
      .maybeSingle();

    if (error) {
      console.error('Supabase getProfileByIdentifier error:', error.message);
      return null;
    }
    if (data) return data as UserProfile;

    if (trimmed.includes('@')) {
      const { data: byEmail, error: emailErr } = await supabase
        .from('profiles')
        .select('*')
        .ilike('email', trimmed)
        .maybeSingle();
      if (!emailErr && byEmail) {
        return byEmail as UserProfile;
      }
    }

    return null;
  }

  async createProfile(profile: Omit<UserProfile, 'id' | 'created_at'>, plainPassword?: string): Promise<UserProfile> {
    const passwordHash = plainPassword ? await this.hashPassword(profile.identifier, plainPassword) : profile.password_hash;
    const cleanEmail = profile.email && profile.email.trim() ? profile.email.trim() : null;

    const newProfile: UserProfile = {
      ...profile,
      email: cleanEmail,
      password_hash: passwordHash,
      id: this.generateId(),
      created_at: new Date().toISOString(),
    };

    let { data, error } = await supabase.from('profiles').insert([newProfile]).select().maybeSingle();

    if (error && error.message.includes('password_hash')) {
      const { password_hash: _ph, ...withoutHash } = newProfile;
      const retry1 = await supabase.from('profiles').insert([withoutHash]).select().maybeSingle();
      data = retry1.data;
      error = retry1.error;

      if (error && (error.message.includes('email') || error.message.includes('null value'))) {
        const fallbackEmail = `${profile.identifier.trim().toLowerCase()}@noemail.simpkn.umm`;
        const retry2 = await supabase
          .from('profiles')
          .insert([{ ...withoutHash, email: fallbackEmail }])
          .select()
          .maybeSingle();
        data = retry2.data;
        error = retry2.error;
      }
    } else if (error && (error.message.includes('email') || error.message.includes('null value'))) {
      const fallbackEmail = `${profile.identifier.trim().toLowerCase()}@noemail.simpkn.umm`;
      const retryEmail = await supabase
        .from('profiles')
        .insert([{ ...newProfile, email: fallbackEmail }])
        .select()
        .maybeSingle();
      data = retryEmail.data;
      error = retryEmail.error;
    }

    if (error || !data) {
      throw new Error(error?.message || 'Gagal menyimpan akun pengguna ke database Supabase.');
    }

    if (plainPassword) {
      await this.setUserPassword(data.id, data.identifier, plainPassword);
    }
    this.notify('profiles');
    return data as UserProfile;
  }

  async updateProfile(id: string, updates: Partial<UserProfile>, plainPassword?: string): Promise<UserProfile | null> {
    const cleanUpdates: Partial<UserProfile> = { ...updates };
    if (cleanUpdates.email !== undefined) {
      cleanUpdates.email = cleanUpdates.email && cleanUpdates.email.trim() ? cleanUpdates.email.trim() : null;
    }
    const payload = { ...cleanUpdates, updated_at: new Date().toISOString() };

    let { data, error } = await supabase.from('profiles').update(payload).eq('id', id).select().maybeSingle();
    if (error && (error.message.includes('email') || error.message.includes('null value')) && payload.email === null) {
      const existing = await this.getProfileById(id);
      const fallbackEmail = `${(existing?.identifier || id).toLowerCase()}@noemail.simpkn.umm`;
      const retry = await supabase
        .from('profiles')
        .update({ ...payload, email: fallbackEmail })
        .eq('id', id)
        .select()
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      throw new Error(error.message);
    }

    if (plainPassword && data) {
      await this.setUserPassword(id, (data as UserProfile).identifier, plainPassword);
    }

    this.notify('profiles');
    return (data as UserProfile) || (await this.getProfileById(id));
  }

  // --- PKN REGISTRATIONS & AUDIT HISTORY ---
  private readonly GROUP_NOTES_MARKER = '\n\n[ANGGOTA_KELOMPOK_PKN]:';

  private normalizePKNRegistration(raw: PKNRegistration): PKNRegistration {
    let members: PKNGroupMember[] = Array.isArray(raw.group_members) ? raw.group_members : [];
    let cleanNotes = raw.notes || '';

    if (cleanNotes.includes(this.GROUP_NOTES_MARKER)) {
      const [baseNotes, jsonPart] = cleanNotes.split(this.GROUP_NOTES_MARKER);
      cleanNotes = baseNotes;
      if (members.length === 0 && jsonPart) {
        try {
          const parsed = JSON.parse(jsonPart.trim());
          if (Array.isArray(parsed)) {
            members = parsed;
          }
        } catch {
          // Ignore malformed legacy marker
        }
      }
    }

    return {
      ...raw,
      krs_url: raw.krs_url || raw.proposal_url,
      group_members: members,
      notes: cleanNotes,
    };
  }

  private async insertPKNRegistrationWithFallback(newReg: PKNRegistration): Promise<PKNRegistration> {
    let { data, error } = await supabase.from('pkn_registrations').insert([newReg]).select().single();

    if (
      error &&
      (error.message.includes('krs_url') ||
        error.message.includes('group_members') ||
        error.message.includes('confirmed_at') ||
        error.message.includes('confirmed_by') ||
        error.message.includes('period_label') ||
        error.message.includes('rejection_reason') ||
        error.message.includes('schema cache'))
    ) {
      const {
        krs_url,
        group_members,
        confirmed_at: _ca,
        confirmed_by: _cb,
        confirmed_by_name: _cbn,
        period_label: _pl,
        rejection_reason: _rr,
        ...rest
      } = newReg;
      const fallbackNotes =
        group_members && group_members.length > 0
          ? `${rest.notes || ''}${this.GROUP_NOTES_MARKER}${JSON.stringify(group_members)}`
          : rest.notes;

      const retry = await supabase
        .from('pkn_registrations')
        .insert([
          {
            ...rest,
            proposal_url: krs_url || rest.proposal_url,
            notes: fallbackNotes,
          },
        ])
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      throw new Error(error?.message || 'Gagal menyimpan pendaftaran PKN ke Supabase.');
    }
    return this.normalizePKNRegistration(data as PKNRegistration);
  }

  private async updatePKNRegistrationWithFallback(
    id: string,
    updates: Partial<PKNRegistration>
  ): Promise<PKNRegistration | null> {
    const payload: Record<string, unknown> = { ...updates, updated_at: new Date().toISOString() };
    let { data, error } = await supabase
      .from('pkn_registrations')
      .update(payload)
      .eq('id', id)
      .select()
      .maybeSingle();

    if (
      error &&
      (error.message.includes('confirmed_at') ||
        error.message.includes('confirmed_by') ||
        error.message.includes('period_label') ||
        error.message.includes('rejection_reason') ||
        error.message.includes('krs_url') ||
        error.message.includes('group_members') ||
        error.message.includes('schema cache'))
    ) {
      const {
        confirmed_at: _ca,
        confirmed_by: _cb,
        confirmed_by_name: _cbn,
        period_label: _pl,
        rejection_reason: _rr,
        krs_url,
        group_members,
        ...safeUpdates
      } = payload as Partial<PKNRegistration> & Record<string, unknown>;

      if (krs_url && !safeUpdates.proposal_url) {
        safeUpdates.proposal_url = krs_url;
      }
      if (Array.isArray(group_members) && typeof safeUpdates.notes === 'string') {
        safeUpdates.notes =
          group_members.length > 0
            ? `${safeUpdates.notes}${this.GROUP_NOTES_MARKER}${JSON.stringify(group_members)}`
            : safeUpdates.notes;
      }

      const retry = await supabase
        .from('pkn_registrations')
        .update(safeUpdates)
        .eq('id', id)
        .select()
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      throw new Error(error.message);
    }
    return data ? this.normalizePKNRegistration(data as PKNRegistration) : null;
  }

  async getPKNRegistrations(): Promise<PKNRegistration[]> {
    const { data, error } = await supabase
      .from('pkn_registrations')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      console.error('Supabase getPKNRegistrations error:', error.message);
      return [];
    }
    return ((data || []) as PKNRegistration[]).map((r) => this.normalizePKNRegistration(r));
  }

  async getPKNRegistrationHistory(registrationId?: string): Promise<PKNRegistrationHistory[]> {
    let query = supabase
      .from('pkn_registration_history')
      .select('*')
      .order('created_at', { ascending: false });
    if (registrationId) {
      query = query.eq('registration_id', registrationId);
    }
    const { data, error } = await query;
    if (error) {
      // Fallback safely if table hasn't been migrated yet
      return [];
    }
    return (data || []) as PKNRegistrationHistory[];
  }

  async recordPKNRegistrationHistory(
    entry: Omit<PKNRegistrationHistory, 'id' | 'created_at'>
  ): Promise<void> {
    const payload: PKNRegistrationHistory = {
      ...entry,
      id: this.generateId(),
      created_at: new Date().toISOString(),
    };
    const { error } = await supabase.from('pkn_registration_history').insert([payload]);
    if (!error) {
      this.notify('pkn_registration_history');
    }
  }

  private async notifySuperAdmins(title: string, message: string, actionUrl = '/pkn_registration') {
    const profiles = await this.getProfiles();
    const superAdmins = profiles.filter((p) => p.role === 'super_admin' && p.is_active);
    await Promise.all(
      superAdmins.map((sa) =>
        this.createNotification({
          user_id: sa.id,
          title,
          message,
          type: 'info',
          action_url: actionUrl,
        })
      )
    );
  }

  async createPKNRegistration(
    reg: Omit<PKNRegistration, 'id' | 'created_at' | 'updated_at'>,
    actor?: UserProfile | null
  ): Promise<PKNRegistration> {
    const requestedStatus = reg.status === 'draft' ? 'draft' : 'submitted';
    if (actor?.role === 'mahasiswa' && reg.student_id !== actor.id) {
      throw new Error('Mahasiswa hanya dapat membuat pendaftaran PKN atas nama akun sendiri.');
    }

    const companies = await this.getCompanies();
    const directoryCompany = reg.company_id
      ? companies.find((c) => c.id === reg.company_id && c.is_active)
      : undefined;

    if (requestedStatus === 'submitted') {
      if (!directoryCompany || directoryCompany.verification_status !== 'verified') {
        throw new Error(
          'Instansi tujuan harus dipilih dari Direktori Instansi yang telah disetujui.'
        );
      }
    }

    const now = new Date().toISOString();
    const newReg: PKNRegistration = {
      ...reg,
      id: this.generateId(),
      status: requestedStatus,
      company_id: directoryCompany ? directoryCompany.id : reg.company_id || null,
      company_name: directoryCompany ? directoryCompany.name : reg.company_name.trim(),
      company_address: directoryCompany
        ? `${directoryCompany.address}, ${directoryCompany.city}`
        : reg.company_address.trim(),
      group_members: reg.group_members || [],
      confirmed_at: null,
      confirmed_by: null,
      confirmed_by_name: null,
      created_at: now,
      updated_at: now,
    };

    const created = await this.insertPKNRegistrationWithFallback(newReg);

    await this.recordPKNRegistrationHistory({
      registration_id: created.id,
      action: requestedStatus === 'draft' ? 'DRAFT_SAVED' : 'SUBMITTED',
      previous_status: null,
      new_status: created.status,
      new_company_id: created.company_id || null,
      new_company_name: created.company_name,
      notes:
        requestedStatus === 'draft'
          ? 'Mahasiswa menyimpan draf pendaftaran PKN.'
          : 'Mahasiswa mengirimkan pendaftaran PKN untuk konfirmasi Superadmin Prodi.',
      acted_by: actor?.id || created.student_id,
      acted_by_name: actor?.full_name || created.student_name,
      acted_by_role: actor?.role || 'mahasiswa',
    });

    if (requestedStatus === 'submitted') {
      await this.notifySuperAdmins(
        'Pendaftaran PKN Baru Menunggu Konfirmasi',
        `${created.student_name} (${created.student_nim}) mengajukan PKN di ${created.company_name}.`
      );
    }

    this.notify('pkn_registrations');
    return created;
  }

  async resubmitPKNRegistration(
    id: string,
    updates: Partial<PKNRegistration>,
    actor: UserProfile
  ): Promise<PKNRegistration> {
    if (actor.role !== 'mahasiswa') {
      throw new Error('Hanya mahasiswa pemilik pendaftaran yang dapat memperbarui formulir.');
    }

    const allRegs = await this.getPKNRegistrations();
    const existing = allRegs.find((r) => r.id === id);
    if (!existing) {
      throw new Error('Data pendaftaran PKN tidak ditemukan.');
    }
    if (existing.student_id !== actor.id) {
      throw new Error('Anda tidak memiliki izin mengubah pendaftaran ini.');
    }
    if (existing.status !== 'draft' && existing.status !== 'revision_required') {
      throw new Error('Hanya pendaftaran berstatus Draf atau Perlu Perbaikan yang dapat diubah.');
    }

    const targetStatus = updates.status === 'draft' ? 'draft' : 'submitted';
    const companies = await this.getCompanies();
    const targetCompId = updates.company_id ?? existing.company_id;
    const directoryCompany = targetCompId
      ? companies.find((c) => c.id === targetCompId && c.is_active)
      : undefined;

    if (targetStatus === 'submitted') {
      if (!directoryCompany || directoryCompany.verification_status !== 'verified') {
        throw new Error(
          'Instansi tujuan harus dipilih dari Direktori Instansi yang telah disetujui.'
        );
      }
    }

    const sanitized: Partial<PKNRegistration> = {
      company_id: directoryCompany ? directoryCompany.id : targetCompId || null,
      company_name: directoryCompany ? directoryCompany.name : updates.company_name || existing.company_name,
      company_address: directoryCompany
        ? `${directoryCompany.address}, ${directoryCompany.city}`
        : updates.company_address || existing.company_address,
      contact_name: updates.contact_name ?? existing.contact_name,
      contact_phone: updates.contact_phone ?? existing.contact_phone,
      start_date: updates.start_date ?? existing.start_date,
      end_date: updates.end_date ?? existing.end_date,
      period_label: updates.period_label ?? existing.period_label,
      krs_url: updates.krs_url ?? existing.krs_url,
      acceptance_letter_url: updates.acceptance_letter_url ?? existing.acceptance_letter_url,
      group_members: updates.group_members ?? existing.group_members,
      notes: updates.notes ?? existing.notes,
      status: targetStatus,
      submitted_at: targetStatus === 'submitted' ? new Date().toISOString() : existing.submitted_at,
    };

    const updated = await this.updatePKNRegistrationWithFallback(id, sanitized);
    if (!updated) {
      throw new Error('Gagal memperbarui pendaftaran PKN.');
    }

    const action: PKNHistoryAction =
      existing.status === 'revision_required' && targetStatus === 'submitted'
        ? 'RESUBMITTED'
        : targetStatus === 'draft'
        ? 'DRAFT_SAVED'
        : 'SUBMITTED';

    await this.recordPKNRegistrationHistory({
      registration_id: id,
      action,
      previous_status: existing.status,
      new_status: updated.status,
      previous_company_id: existing.company_id || null,
      previous_company_name: existing.company_name,
      new_company_id: updated.company_id || null,
      new_company_name: updated.company_name,
      notes:
        action === 'RESUBMITTED'
          ? 'Mahasiswa mengirimkan perbaikan data pendaftaran PKN.'
          : action === 'SUBMITTED'
          ? 'Mahasiswa mengirimkan pendaftaran PKN dari draf.'
          : 'Mahasiswa memperbarui draf pendaftaran PKN.',
      acted_by: actor.id,
      acted_by_name: actor.full_name,
      acted_by_role: actor.role,
    });

    if (targetStatus === 'submitted') {
      await this.notifySuperAdmins(
        action === 'RESUBMITTED' ? 'Perbaikan Pendaftaran PKN Dikirim' : 'Pendaftaran PKN Baru Menunggu Konfirmasi',
        `${updated.student_name} (${updated.student_nim}) mengirimkan pendaftaran PKN di ${updated.company_name}.`
      );
    }

    this.notify('pkn_registrations');
    return updated;
  }

  async processPKNDecision(params: {
    registrationId: string;
    action: 'CONFIRMED' | 'REJECTED' | 'REVISION_REQUIRED' | 'CANCELLED' | 'PLACEMENT_CHANGED' | 'UNDER_REVIEW';
    actor: UserProfile;
    companyId?: string | null;
    lecturerId?: string | null;
    fieldSupervisorId?: string | null;
    notes?: string;
  }): Promise<PKNRegistration> {
    const { registrationId, action, actor, companyId, lecturerId, fieldSupervisorId, notes } = params;

    if (!actor || actor.role !== 'super_admin' || !actor.is_active) {
      throw new Error(
        'Akses ditolak: Hanya Superadmin Prodi aktif yang berwenang mengonfirmasi, menolak, meminta perbaikan, atau mengubah penempatan PKN.'
      );
    }

    const [allRegs, companies, profiles] = await Promise.all([
      this.getPKNRegistrations(),
      this.getCompanies(),
      this.getProfiles(),
    ]);

    const existing = allRegs.find((r) => r.id === registrationId);
    if (!existing) {
      throw new Error('Data pendaftaran PKN tidak ditemukan.');
    }

    const now = new Date().toISOString();
    const cleanNotes = (notes || '').trim();
    const targetLecturerId = lecturerId !== undefined ? lecturerId : existing.lecturer_id;
    const targetPlId = fieldSupervisorId !== undefined ? fieldSupervisorId : existing.field_supervisor_id;
    const lecturer = profiles.find((p) => p.id === targetLecturerId);
    const pl = profiles.find((p) => p.id === targetPlId);

    let updates: Partial<PKNRegistration> = {};
    let historyAction: PKNHistoryAction = action;
    let newCompanyId = existing.company_id || null;
    let newCompanyName = existing.company_name;

    if (action === 'CONFIRMED') {
      const targetCompId = companyId || existing.company_id;
      const verifiedComp = getVerifiedDirectoryCompany(targetCompId, companies);
      if (!verifiedComp) {
        throw new Error(
          'Pendaftaran tidak dapat dikonfirmasi: instansi belum terdaftar atau belum disetujui di Direktori Instansi.'
        );
      }
      if (!targetLecturerId || !lecturer) {
        throw new Error(
          'Silakan tetapkan Dosen Pembimbing sebelum mengonfirmasi pendaftaran PKN.'
        );
      }

      newCompanyId = verifiedComp.id;
      newCompanyName = verifiedComp.name;

      updates = {
        status: 'approved',
        company_id: verifiedComp.id,
        company_name: verifiedComp.name,
        company_address: `${verifiedComp.address}, ${verifiedComp.city}`,
        lecturer_id: lecturer.id,
        lecturer_name: lecturer.full_name,
        field_supervisor_id: pl?.id || existing.field_supervisor_id,
        field_supervisor_name: pl?.full_name || existing.field_supervisor_name,
        admin_notes: cleanNotes || 'Pendaftaran dan penempatan instansi telah dikonfirmasi Superadmin Prodi.',
        rejection_reason: null,
        confirmed_at: now,
        confirmed_by: actor.id,
        confirmed_by_name: actor.full_name,
        approved_at: now,
      };
    } else if (action === 'PLACEMENT_CHANGED') {
      if (existing.status !== 'approved' && existing.status !== 'completed') {
        throw new Error('Perubahan penempatan instansi hanya berlaku untuk pendaftaran yang sudah dikonfirmasi.');
      }
      const verifiedComp = getVerifiedDirectoryCompany(companyId, companies);
      if (!verifiedComp) {
        throw new Error('Instansi tujuan baru harus berasal dari Direktori Instansi yang telah disetujui.');
      }
      if (!cleanNotes) {
        throw new Error('Harap cantumkan alasan perubahan penempatan instansi untuk riwayat sistem.');
      }

      newCompanyId = verifiedComp.id;
      newCompanyName = verifiedComp.name;

      updates = {
        company_id: verifiedComp.id,
        company_name: verifiedComp.name,
        company_address: `${verifiedComp.address}, ${verifiedComp.city}`,
        lecturer_id: lecturer?.id || existing.lecturer_id,
        lecturer_name: lecturer?.full_name || existing.lecturer_name,
        field_supervisor_id: pl?.id || existing.field_supervisor_id,
        field_supervisor_name: pl?.full_name || existing.field_supervisor_name,
        admin_notes: cleanNotes,
        confirmed_by: actor.id,
        confirmed_by_name: actor.full_name,
      };
    } else if (action === 'REJECTED') {
      if (!cleanNotes) {
        throw new Error('Alasan penolakan wajib diisi.');
      }
      updates = {
        status: 'rejected',
        admin_notes: cleanNotes,
        rejection_reason: cleanNotes,
        confirmed_by: actor.id,
        confirmed_by_name: actor.full_name,
        approved_at: undefined,
      };
    } else if (action === 'REVISION_REQUIRED') {
      if (!cleanNotes) {
        throw new Error('Catatan perbaikan untuk mahasiswa wajib diisi.');
      }
      updates = {
        status: 'revision_required',
        admin_notes: cleanNotes,
        confirmed_by: actor.id,
        confirmed_by_name: actor.full_name,
      };
    } else if (action === 'CANCELLED') {
      if (!cleanNotes) {
        throw new Error('Alasan pembatalan penempatan wajib diisi.');
      }
      updates = {
        status: 'cancelled',
        admin_notes: cleanNotes,
        rejection_reason: cleanNotes,
        confirmed_by: actor.id,
        confirmed_by_name: actor.full_name,
      };
    } else {
      updates = {
        status: 'under_review',
        lecturer_id: lecturer?.id || existing.lecturer_id,
        lecturer_name: lecturer?.full_name || existing.lecturer_name,
        field_supervisor_id: pl?.id || existing.field_supervisor_id,
        field_supervisor_name: pl?.full_name || existing.field_supervisor_name,
        admin_notes: cleanNotes || existing.admin_notes,
      };
    }

    const updated = await this.updatePKNRegistrationWithFallback(registrationId, updates);
    if (!updated) {
      throw new Error('Gagal memperbarui status pendaftaran PKN di Supabase.');
    }

    // Cascade updated verified placement to Pelaksana PKN child records when placement changes
    if (action === 'PLACEMENT_CHANGED' || (action === 'CONFIRMED' && existing.company_id !== newCompanyId)) {
      const childPayload = { company_id: newCompanyId, company_name: newCompanyName };
      await Promise.allSettled([
        supabase.from('daily_logs').update(childPayload).eq('registration_id', registrationId),
        supabase.from('guidance_sessions').update(childPayload).eq('registration_id', registrationId),
        supabase.from('pkn_reports').update(childPayload).eq('registration_id', registrationId),
      ]);
    }

    await this.recordPKNRegistrationHistory({
      registration_id: registrationId,
      action: historyAction,
      previous_status: existing.status,
      new_status: updated.status,
      previous_company_id: existing.company_id || null,
      previous_company_name: existing.company_name,
      new_company_id: newCompanyId,
      new_company_name: newCompanyName,
      notes: cleanNotes || updates.admin_notes || '',
      acted_by: actor.id,
      acted_by_name: actor.full_name,
      acted_by_role: actor.role,
    });

    await this.logActivity(
      actor.id,
      actor.full_name,
      actor.role,
      `PKN_${action}`,
      'pkn_registration',
      registrationId,
      `Superadmin Prodi ${actor.full_name} melakukan ${action} untuk ${existing.student_name} (${newCompanyName})`
    );

    // Notify student leader and group members
    const studentIds = Array.from(
      new Set([existing.student_id, ...(existing.group_members || []).map((m) => m.id)])
    );

    const notifTitleMap: Record<typeof action, string> = {
      CONFIRMED: 'Pendaftaran PKN Dikonfirmasi — Akses Pelaksana Aktif',
      REJECTED: 'Pendaftaran PKN Ditolak',
      REVISION_REQUIRED: 'Permintaan Perbaikan Pendaftaran PKN',
      CANCELLED: 'Penempatan PKN Dibatalkan',
      PLACEMENT_CHANGED: 'Perubahan Penempatan Instansi PKN',
      UNDER_REVIEW: 'Pendaftaran PKN Sedang Diperiksa',
    };

    const notifType: 'success' | 'warning' | 'error' | 'info' =
      action === 'CONFIRMED'
        ? 'success'
        : action === 'REJECTED' || action === 'CANCELLED'
        ? 'error'
        : action === 'REVISION_REQUIRED'
        ? 'warning'
        : 'info';

    await Promise.all(
      studentIds.map((uid) =>
        this.createNotification({
          user_id: uid,
          title: notifTitleMap[action],
          message:
            action === 'CONFIRMED'
              ? `Selamat! Pendaftaran PKN di ${newCompanyName} telah dikonfirmasi oleh Superadmin Prodi. Seluruh fitur Pelaksana PKN kini aktif.`
              : cleanNotes || `Status pendaftaran PKN Anda di ${newCompanyName} diperbarui.`,
          type: notifType,
          action_url: action === 'CONFIRMED' ? '/daily_logs' : '/pkn_registration',
        })
      )
    );

    if (action === 'CONFIRMED' && updated.lecturer_id) {
      await this.createNotification({
        user_id: updated.lecturer_id,
        title: 'Penugasan Dosen Pembimbing PKN',
        message: `Anda ditugaskan membimbing ${updated.student_name} (${updated.student_nim}) di ${updated.company_name}.`,
        type: 'info',
        action_url: '/guidance',
      });
    }

    this.notify('pkn_registrations');
    return updated;
  }

  async updatePKNRegistration(id: string, updates: Partial<PKNRegistration>): Promise<PKNRegistration | null> {
    const updated = await this.updatePKNRegistrationWithFallback(id, updates);
    this.notify('pkn_registrations');
    return updated;
  }

  private async assertConfirmedStudentPlacement(studentId: string): Promise<{
    registration: PKNRegistration;
    company: Company;
  }> {
    const [regs, companies] = await Promise.all([
      this.getPKNRegistrations(),
      this.getCompanies(),
    ]);
    const reg = getPrimaryStudentRegistration(studentId, regs, companies);
    if (!reg || (reg.status !== 'approved' && reg.status !== 'completed')) {
      throw new Error(
        'Akses Pelaksana PKN Belum Tersedia: Pendaftaran PKN belum dikonfirmasi oleh Superadmin Prodi.'
      );
    }
    const company = getVerifiedDirectoryCompany(reg.company_id, companies);
    if (!company) {
      throw new Error(
        'Akses Pelaksana PKN Terkunci: Instansi penempatan belum terdaftar atau belum disetujui di Direktori Instansi.'
      );
    }
    return { registration: reg, company };
  }

  // --- COMPANIES ---
  async getCompanies(): Promise<Company[]> {
    const { data, error } = await supabase
      .from('companies')
      .select('*')
      .order('name', { ascending: true });
    if (error) {
      console.error('Supabase getCompanies error:', error.message);
      return [];
    }
    return (data || []) as Company[];
  }

  async createCompany(comp: Omit<Company, 'id' | 'created_at'>): Promise<Company> {
    const newComp: Company = {
      ...comp,
      id: this.generateId(),
      created_at: new Date().toISOString(),
    };

    const { data, error } = await supabase.from('companies').insert([newComp]).select().single();
    if (error || !data) {
      throw new Error(error?.message || 'Gagal menambahkan instansi mitra ke Supabase.');
    }
    this.notify('companies');
    return data as Company;
  }

  async updateCompany(id: string, updates: Partial<Company>): Promise<Company | null> {
    const { data, error } = await supabase
      .from('companies')
      .update(updates)
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) {
      throw new Error(error.message);
    }
    this.notify('companies');
    return (data as Company) || null;
  }

  async deleteCompany(id: string): Promise<boolean> {
    const { error } = await supabase.from('companies').delete().eq('id', id);
    if (error) {
      throw new Error(error.message);
    }
    this.notify('companies');
    return true;
  }

  // --- DAILY LOGS ---
  async getDailyLogs(studentId?: string): Promise<DailyLog[]> {
    let query = supabase.from('daily_logs').select('*').order('date', { ascending: false });
    if (studentId) query = query.eq('student_id', studentId);
    const { data, error } = await query;
    if (error) {
      console.error('Supabase getDailyLogs error:', error.message);
      return [];
    }
    return (data || []) as DailyLog[];
  }

  async createDailyLog(log: Omit<DailyLog, 'id' | 'created_at' | 'updated_at'>): Promise<DailyLog> {
    const { registration, company } = await this.assertConfirmedStudentPlacement(log.student_id);

    const newLog: DailyLog = {
      ...log,
      registration_id: registration.id,
      company_id: company.id,
      company_name: company.name,
      status: 'pending',
      id: this.generateId(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    let { data, error } = await supabase.from('daily_logs').insert([newLog]).select().single();
    if (error && (error.message.includes('company_id') || error.message.includes('company_name') || error.message.includes('schema cache'))) {
      const { company_id: _cid, company_name: _cn, ...legacyLog } = newLog;
      const retry = await supabase.from('daily_logs').insert([legacyLog]).select().single();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      throw new Error(error?.message || 'Gagal menyimpan jurnal harian ke Supabase.');
    }
    this.notify('daily_logs');
    return data as DailyLog;
  }

  async updateDailyLog(
    id: string,
    updates: Partial<DailyLog>,
    actor?: UserProfile | null
  ): Promise<DailyLog | null> {
    let sanitized: Partial<DailyLog> = { ...updates };

    if (!actor || actor.role === 'mahasiswa') {
      const targetStudentId = actor?.id || updates.student_id;
      if (targetStudentId) {
        const { registration, company } = await this.assertConfirmedStudentPlacement(targetStudentId);
        const { data: current } = await supabase.from('daily_logs').select('*').eq('id', id).maybeSingle();
        if (!current || (current as DailyLog).student_id !== targetStudentId) {
          throw new Error('Anda tidak memiliki izin mengubah jurnal harian ini.');
        }
        if ((current as DailyLog).status === 'approved') {
          throw new Error('Jurnal yang telah disetujui tidak dapat diubah.');
        }
        const {
          student_id: _sid,
          registration_id: _rid,
          lecturer_feedback: _lf,
          field_supervisor_feedback: _ff,
          ...studentAllowed
        } = sanitized;
        sanitized = {
          ...studentAllowed,
          company_id: company.id,
          company_name: company.name,
          registration_id: registration.id,
          status: 'pending',
        };
      }
    }

    const payload = { ...sanitized, updated_at: new Date().toISOString() };
    let { data, error } = await supabase
      .from('daily_logs')
      .update(payload)
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error && (error.message.includes('company_id') || error.message.includes('company_name') || error.message.includes('schema cache'))) {
      const { company_id: _cid, company_name: _cn, ...legacyPayload } = payload;
      const retry = await supabase.from('daily_logs').update(legacyPayload).eq('id', id).select().maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      throw new Error(error.message);
    }
    this.notify('daily_logs');
    return (data as DailyLog) || null;
  }

  async deleteDailyLog(id: string, actor?: UserProfile | null): Promise<boolean> {
    if (actor?.role === 'mahasiswa') {
      await this.assertConfirmedStudentPlacement(actor.id);
      const { data: current } = await supabase.from('daily_logs').select('*').eq('id', id).maybeSingle();
      if (!current || (current as DailyLog).student_id !== actor.id) {
        throw new Error('Anda tidak memiliki izin menghapus jurnal ini.');
      }
      if ((current as DailyLog).status === 'approved') {
        throw new Error('Jurnal yang sudah disetujui tidak dapat dihapus.');
      }
    }

    const { error } = await supabase.from('daily_logs').delete().eq('id', id);
    if (error) {
      throw new Error(error.message);
    }
    this.notify('daily_logs');
    return true;
  }

  // --- GUIDANCE SESSIONS ---
  async getGuidanceSessions(studentId?: string, lecturerId?: string): Promise<GuidanceSession[]> {
    let query = supabase.from('guidance_sessions').select('*').order('created_at', { ascending: false });
    if (studentId) query = query.eq('student_id', studentId);
    if (lecturerId) query = query.eq('lecturer_id', lecturerId);
    const { data, error } = await query;
    if (error) {
      console.error('Supabase getGuidanceSessions error:', error.message);
      return [];
    }
    return (data || []) as GuidanceSession[];
  }

  async createGuidanceSession(session: Omit<GuidanceSession, 'id' | 'created_at' | 'updated_at'>): Promise<GuidanceSession> {
    const { registration, company } = await this.assertConfirmedStudentPlacement(session.student_id);
    if (!registration.lecturer_id) {
      throw new Error(
        'Dosen pembimbing belum ditetapkan oleh Superadmin Prodi pada pendaftaran PKN Anda.'
      );
    }

    const newSession: GuidanceSession = {
      ...session,
      registration_id: registration.id,
      company_id: company.id,
      company_name: company.name,
      lecturer_id: registration.lecturer_id,
      lecturer_name: registration.lecturer_name || session.lecturer_name || 'Dosen Pembimbing',
      status: 'requested',
      id: this.generateId(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    let { data, error } = await supabase.from('guidance_sessions').insert([newSession]).select().single();
    if (error && (error.message.includes('company_id') || error.message.includes('company_name') || error.message.includes('schema cache'))) {
      const { company_id: _cid, company_name: _cn, ...legacySession } = newSession;
      const retry = await supabase.from('guidance_sessions').insert([legacySession]).select().single();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      throw new Error(error?.message || 'Gagal menyimpan pengajuan bimbingan ke Supabase.');
    }
    this.notify('guidance_sessions');
    return data as GuidanceSession;
  }

  async updateGuidanceSession(id: string, updates: Partial<GuidanceSession>): Promise<GuidanceSession | null> {
    const payload = { ...updates, updated_at: new Date().toISOString() };
    const { data, error } = await supabase
      .from('guidance_sessions')
      .update(payload)
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) {
      throw new Error(error.message);
    }
    this.notify('guidance_sessions');
    return (data as GuidanceSession) || null;
  }

  // --- PKN REPORTS ---
  async getPKNReports(studentId?: string): Promise<PKNReport[]> {
    let query = supabase.from('pkn_reports').select('*').order('version', { ascending: false });
    if (studentId) query = query.eq('student_id', studentId);
    const { data, error } = await query;
    if (error) {
      console.error('Supabase getPKNReports error:', error.message);
      return [];
    }
    return (data || []) as PKNReport[];
  }

  async createPKNReport(rep: Omit<PKNReport, 'id' | 'created_at'>): Promise<PKNReport> {
    const { registration, company } = await this.assertConfirmedStudentPlacement(rep.student_id);

    const newRep: PKNReport = {
      ...rep,
      registration_id: registration.id,
      company_id: company.id,
      company_name: company.name,
      status: 'submitted',
      id: this.generateId(),
      created_at: new Date().toISOString(),
    };

    let { data, error } = await supabase.from('pkn_reports').insert([newRep]).select().single();
    if (error && (error.message.includes('company_id') || error.message.includes('company_name') || error.message.includes('schema cache'))) {
      const { company_id: _cid, company_name: _cn, ...legacyRep } = newRep;
      const retry = await supabase.from('pkn_reports').insert([legacyRep]).select().single();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      throw new Error(error?.message || 'Gagal menyimpan laporan PKN ke Supabase.');
    }
    this.notify('pkn_reports');
    return data as PKNReport;
  }

  async updatePKNReport(id: string, updates: Partial<PKNReport>): Promise<PKNReport | null> {
    const { data, error } = await supabase
      .from('pkn_reports')
      .update(updates)
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) {
      throw new Error(error.message);
    }
    this.notify('pkn_reports');
    return (data as PKNReport) || null;
  }

  // --- MBKM PROGRAMS & REGISTRATIONS ---
  async getMBKMPrograms(): Promise<MBKMProgram[]> {
    const { data, error } = await supabase
      .from('mbkm_programs')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      console.error('Supabase getMBKMPrograms error:', error.message);
      return [];
    }
    return ((data || []) as Array<Partial<MBKMProgram>>).map(p => ({
      ...(p as MBKMProgram),
      registered_count: p.registered_count ?? 0,
    }));
  }

  async createMBKMProgram(prog: Omit<MBKMProgram, 'id' | 'created_at' | 'registered_count'>): Promise<MBKMProgram> {
    const payload = {
      ...prog,
      id: this.generateId(),
      created_at: new Date().toISOString(),
    };

    const { data, error } = await supabase.from('mbkm_programs').insert([payload]).select().single();
    if (error || !data) {
      throw new Error(error?.message || 'Gagal menambahkan program MBKM ke Supabase.');
    }
    this.notify('mbkm_programs');
    return { ...(data as MBKMProgram), registered_count: (data as Partial<MBKMProgram>).registered_count ?? 0 };
  }

  async getMBKMRegistrations(studentId?: string): Promise<MBKMRegistration[]> {
    let query = supabase.from('mbkm_registrations').select('*').order('created_at', { ascending: false });
    if (studentId) query = query.eq('student_id', studentId);
    const { data, error } = await query;
    if (error) {
      console.error('Supabase getMBKMRegistrations error:', error.message);
      return [];
    }
    return (data || []) as MBKMRegistration[];
  }

  async createMBKMRegistration(reg: Omit<MBKMRegistration, 'id' | 'created_at' | 'updated_at'>): Promise<MBKMRegistration> {
    const newReg: MBKMRegistration = {
      ...reg,
      id: this.generateId(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase.from('mbkm_registrations').insert([newReg]).select().single();
    if (error || !data) {
      throw new Error(error?.message || 'Gagal mendaftar program MBKM ke Supabase.');
    }
    this.notify('mbkm_registrations');
    return data as MBKMRegistration;
  }

  // --- ASSESSMENTS & COMPONENTS ---
  async getAssessmentComponents(): Promise<AssessmentComponent[]> {
    const { data, error } = await supabase.from('assessment_components').select('*');
    if (error) {
      console.error('Supabase getAssessmentComponents error:', error.message);
      return [];
    }
    return (data || []) as AssessmentComponent[];
  }

  async createAssessmentComponent(comp: Omit<AssessmentComponent, 'id'>): Promise<AssessmentComponent> {
    const newComp: AssessmentComponent = {
      ...comp,
      id: this.generateId(),
    };
    const { data, error } = await supabase.from('assessment_components').insert([newComp]).select().single();
    if (error || !data) {
      throw new Error(error?.message || 'Gagal menambahkan komponen penilaian ke Supabase.');
    }
    this.notify('assessment_components');
    return data as AssessmentComponent;
  }

  async deleteAssessmentComponent(id: string): Promise<boolean> {
    const { error } = await supabase.from('assessment_components').delete().eq('id', id);
    if (error) {
      throw new Error(error.message);
    }
    this.notify('assessment_components');
    return true;
  }

  async getAssessments(registrationId?: string): Promise<Assessment[]> {
    let query = supabase.from('assessments').select('*').order('submitted_at', { ascending: false });
    if (registrationId) query = query.eq('registration_id', registrationId);
    const { data, error } = await query;
    if (error) {
      console.error('Supabase getAssessments error:', error.message);
      return [];
    }
    return (data || []) as Assessment[];
  }

  async saveAssessment(
    assessment: Omit<Assessment, 'id' | 'submitted_at'>,
    actorRole?: UserProfile['role']
  ): Promise<Assessment> {
    if (actorRole === 'mahasiswa') {
      throw new Error('Mahasiswa tidak memiliki wewenang untuk menginput atau mengubah nilai.');
    }

    const [regs, companies] = await Promise.all([
      this.getPKNRegistrations(),
      this.getCompanies(),
    ]);
    const reg = regs.find((r) => r.id === assessment.registration_id);
    if (!reg || (reg.status !== 'approved' && reg.status !== 'completed')) {
      throw new Error(
        'Penilaian hanya dapat diberikan kepada mahasiswa dengan pendaftaran PKN yang telah dikonfirmasi Superadmin Prodi.'
      );
    }
    const verifiedComp = getVerifiedDirectoryCompany(reg.company_id, companies);
    if (!verifiedComp) {
      throw new Error(
        'Penilaian diblokir karena instansi penempatan belum disetujui di Direktori Instansi.'
      );
    }
    if (!isStudentInRegistration(assessment.student_id, reg)) {
      throw new Error('Identitas mahasiswa tidak cocok dengan pendaftaran PKN terkait.');
    }

    const { data: existing } = await supabase
      .from('assessments')
      .select('id')
      .eq('registration_id', assessment.registration_id)
      .eq('evaluator_role', assessment.evaluator_role)
      .maybeSingle();

    const payload: Assessment = {
      ...assessment,
      id: existing?.id || this.generateId(),
      submitted_at: new Date().toISOString(),
    };

    const { data, error } = await supabase.from('assessments').upsert([payload]).select().single();
    if (error || !data) {
      throw new Error(error?.message || 'Gagal menyimpan penilaian ke Supabase.');
    }
    this.notify('assessments');
    return data as Assessment;
  }

  // --- COURSE CONVERSIONS ---
  async getCourseConversions(studentId?: string): Promise<CourseConversion[]> {
    let query = supabase.from('course_conversions').select('*').order('created_at', { ascending: false });
    if (studentId) query = query.eq('student_id', studentId);
    const { data, error } = await query;
    if (error) {
      console.error('Supabase getCourseConversions error:', error.message);
      return [];
    }
    return (data || []) as CourseConversion[];
  }

  async createCourseConversion(conv: Omit<CourseConversion, 'id' | 'created_at'>): Promise<CourseConversion> {
    const newConv: CourseConversion = {
      ...conv,
      id: this.generateId(),
      created_at: new Date().toISOString(),
    };

    const { data, error } = await supabase.from('course_conversions').insert([newConv]).select().single();
    if (error || !data) {
      throw new Error(error?.message || 'Gagal mengajukan konversi SKS ke Supabase.');
    }
    this.notify('course_conversions');
    return data as CourseConversion;
  }

  async updateCourseConversion(id: string, updates: Partial<CourseConversion>): Promise<CourseConversion | null> {
    const { data, error } = await supabase
      .from('course_conversions')
      .update(updates)
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) {
      throw new Error(error.message);
    }
    this.notify('course_conversions');
    return (data as CourseConversion) || null;
  }

  // --- CERTIFICATES ---
  async getCertificates(studentId?: string): Promise<Certificate[]> {
    let query = supabase.from('certificates').select('*').order('created_at', { ascending: false });
    if (studentId) query = query.eq('student_id', studentId);
    const { data, error } = await query;
    if (error) {
      console.error('Supabase getCertificates error:', error.message);
      return [];
    }
    return (data || []) as Certificate[];
  }

  async createCertificate(cert: Omit<Certificate, 'id' | 'created_at'>): Promise<Certificate> {
    const newCert: Certificate = {
      ...cert,
      id: this.generateId(),
      created_at: new Date().toISOString(),
    };

    const { data, error } = await supabase.from('certificates').insert([newCert]).select().single();
    if (error || !data) {
      throw new Error(error?.message || 'Gagal menerbitkan sertifikat ke Supabase.');
    }
    this.notify('certificates');
    return data as Certificate;
  }

  // --- NOTIFICATIONS ---
  async getNotifications(userId: string): Promise<AppNotification[]> {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) {
      console.error('Supabase getNotifications error:', error.message);
      return [];
    }
    return (data || []) as AppNotification[];
  }

  async createNotification(notif: Omit<AppNotification, 'id' | 'created_at' | 'is_read'>): Promise<AppNotification> {
    const newNotif: AppNotification = {
      ...notif,
      id: this.generateId(),
      is_read: false,
      created_at: new Date().toISOString(),
    };

    const { data, error } = await supabase.from('notifications').insert([newNotif]).select().maybeSingle();
    if (error) {
      console.error('Supabase createNotification error:', error.message);
      return newNotif;
    }
    this.notify('notifications');
    return (data as AppNotification) || newNotif;
  }

  async markNotificationRead(id: string): Promise<void> {
    const { error } = await supabase.from('notifications').update({ is_read: true }).eq('id', id);
    if (!error) {
      this.notify('notifications');
    }
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    const { error } = await supabase.from('notifications').update({ is_read: true }).eq('user_id', userId);
    if (!error) {
      this.notify('notifications');
    }
  }

  // --- ANNOUNCEMENTS ---
  async getAnnouncements(): Promise<Announcement[]> {
    const { data, error } = await supabase
      .from('announcements')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      console.error('Supabase getAnnouncements error:', error.message);
      return [];
    }
    return (data || []) as Announcement[];
  }

  async createAnnouncement(ann: Omit<Announcement, 'id' | 'created_at'>): Promise<Announcement> {
    const newAnn: Announcement = {
      ...ann,
      id: this.generateId(),
      created_at: new Date().toISOString(),
    };

    const { data, error } = await supabase.from('announcements').insert([newAnn]).select().single();
    if (error || !data) {
      throw new Error(error?.message || 'Gagal membuat pengumuman di Supabase.');
    }
    this.notify('announcements');
    return data as Announcement;
  }

  async updateAnnouncement(id: string, updates: Partial<Announcement>): Promise<Announcement | null> {
    const { data, error } = await supabase
      .from('announcements')
      .update(updates)
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) {
      throw new Error(error.message);
    }
    this.notify('announcements');
    return (data as Announcement) || null;
  }

  async deleteAnnouncement(id: string): Promise<boolean> {
    const { error } = await supabase.from('announcements').delete().eq('id', id);
    if (error) {
      throw new Error(error.message);
    }
    this.notify('announcements');
    return true;
  }

  // --- ACTIVITY LOGS ---
  async getActivityLogs(): Promise<ActivityLog[]> {
    const { data, error } = await supabase
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) {
      console.error('Supabase getActivityLogs error:', error.message);
      return [];
    }
    return (data || []) as ActivityLog[];
  }

  // --- SYSTEM SETTINGS ---
  async getSystemSettings(): Promise<SystemSettings> {
    const { data, error } = await supabase
      .from('system_settings')
      .select('*')
      .eq('id', 'primary')
      .maybeSingle();
    if (!error && data) {
      const record = data as SystemSettings;
      const resolvedFavicon =
        record.favicon_url || getCachedFaviconUrl() || DEFAULT_FAVICON_URL;
      if (record.favicon_url) {
        setCachedFaviconUrl(record.favicon_url);
      }
      return {
        ...record,
        favicon_url: resolvedFavicon,
      };
    }
    return {
      ...DEFAULT_SYSTEM_SETTINGS,
      favicon_url: getCachedFaviconUrl() || DEFAULT_FAVICON_URL,
    };
  }

  async updateSystemSettings(updates: Partial<SystemSettings>): Promise<SystemSettings> {
    const current = await this.getSystemSettings();
    const updated: SystemSettings = { ...current, ...updates, id: 'primary' };

    if (updated.favicon_url) {
      setCachedFaviconUrl(updated.favicon_url);
    }

    let { data, error } = await supabase
      .from('system_settings')
      .upsert([updated])
      .select()
      .single();

    if (
      error &&
      (error.message.includes('favicon_url') || error.message.includes('schema cache'))
    ) {
      const { favicon_url, ...withoutFavicon } = updated;
      const retry = await supabase
        .from('system_settings')
        .upsert([withoutFavicon])
        .select()
        .single();
      if (!retry.error && retry.data) {
        this.notify('system_settings');
        return {
          ...(retry.data as SystemSettings),
          favicon_url: favicon_url || DEFAULT_FAVICON_URL,
        };
      }
      error = retry.error;
    }

    if (error || !data) {
      throw new Error(error?.message || 'Gagal memperbarui pengaturan sistem di Supabase.');
    }
    this.notify('system_settings');
    return {
      ...(data as SystemSettings),
      favicon_url:
        (data as SystemSettings).favicon_url || updated.favicon_url || DEFAULT_FAVICON_URL,
    };
  }

  // --- FILE UPLOAD (Supabase Storage) ---
  async uploadFile(bucketName: string, path: string, file: File): Promise<string> {
    const { data, error } = await supabase.storage.from(bucketName).upload(path, file, {
      upsert: true
    });
    if (!error && data) {
      const { data: publicUrlData } = supabase.storage.from(bucketName).getPublicUrl(path);
      if (publicUrlData?.publicUrl) return publicUrlData.publicUrl;
    }

    // Fallback to base64 data URI only if bucket isn't provisioned yet and file <= 2MB
    if (file.size <= 2 * 1024 * 1024) {
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error(error?.message || 'Gagal membaca berkas.'));
        reader.readAsDataURL(file);
      });
    }

    throw new Error(error?.message || `Gagal mengunggah file ke Supabase Storage (${bucketName}).`);
  }
}

export const dbService = new DatabaseService();
