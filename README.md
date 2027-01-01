<div align="center">

# SIMPKN Pro Edition
### Sistem Informasi Praktik Kerja Nyata (PKN) & MBKM — Informatika UMM

Platform manajemen akademik terintegrasi untuk mengelola seluruh siklus **Praktik Kerja Nyata (PKN)**, magang industri, dan program **Merdeka Belajar Kampus Merdeka (MBKM)** Program Studi Informatika secara *real-time* di atas **Supabase** dan **Vercel**.

[![Live Demo](https://img.shields.io/badge/Live_App-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://simpkn-pro-edition.vercel.app/)
[![React](https://img.shields.io/badge/React-19.0-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5%2B-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_%26_Realtime-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![License](https://img.shields.io/badge/License-Apache_2.0-D22128?style=for-the-badge&logo=apache&logoColor=white)](https://www.apache.org/licenses/LICENSE-2.0)

</div>

---

## Daftar Isi

- [Tentang Aplikasi](#tentang-aplikasi)
- [Fitur Utama](#fitur-utama)
- [Hak Akses & Peran Pengguna (RBAC)](#hak-akses--peran-pengguna-rbac)
- [Arsitektur & Teknologi](#arsitektur--teknologi)
- [Skema Database & Storage Supabase](#skema-database--storage-supabase)
- [Struktur Direktori (Per Modul Sidebar)](#struktur-direktori-per-modul-sidebar)
- [Instalasi & Pengembangan Lokal](#instalasi--pengembangan-lokal)
- [Panduan Deploy ke Vercel](#panduan-deploy-ke-vercel)
- [Skrip NPM](#skrip-npm)
- [Daftar Pustaka](#daftar-pustaka)

---

## Tentang Aplikasi

**SIMPKN (Sistem Informasi PKN & MBKM)** mendigitalisasi alur administrasi, validasi pendaftaran, bimbingan dosen, monitoring kegiatan harian, hingga penilaian akhir, ekspor laporan PDF profesional, dan penerbitan sertifikat digital PKN/MBKM. Seluruh proses **CRUD**, penyimpanan berkas, dan notifikasi berjalan secara langsung (*real-time*) menggunakan **Supabase PostgreSQL**, **Supabase Storage**, dan **Supabase Realtime** tanpa data statis atau dummy.

---

## Fitur Utama

### 1. Autentikasi & Manajemen Akun Berbasis Identitas Akademik
- **Login Tanpa Verifikasi Email**: Mahasiswa masuk menggunakan **NIM**, Dosen menggunakan **NIDN**, Koordinator/Pembimbing Lapangan menggunakan **NIP / ID Mitra**, dan Super Admin menggunakan **Username**.
- **Registrasi Mahasiswa Mandiri & Reset Kata Sandi**: Verifikasi kredensial tersimpan aman di Supabase dengan hashing `SHA-256`.
- **Pengaturan Profil Universal (Semua Role)**: Setiap peran dapat memperbarui data profil, kontak, informasi akademik/instansi, mengunggah foto profil ke Supabase Storage, mengganti kata sandi, serta memilih tema **Light / Dark Mode**.

### 2. Siklus Pendaftaran, Validasi Prodi & Pelaksanaan PKN
- **Pendaftaran PKN Individu & Kelompok**: Mahasiswa dapat mendaftarkan diri beserta hingga **4 anggota kelompok** yang dipilih langsung dari daftar mahasiswa terdaftar di sistem, memilih instansi resmi dari **Direktori Instansi**, serta mengunggah **Scan Lampiran KRS PKN** dan berkas pendukung.
- **Konfirmasi & Validasi Superadmin Prodi**: Seluruh akses submenu **Pelaksana PKN** (**Jurnal Kegiatan Harian**, **Bimbingan Dosen**, **Naskah Laporan PKN**, dan **Hasil Rekap Nilai**) terkunci otomatis dan hanya terbuka secara *real-time* setelah pendaftaran dikonfirmasi oleh Superadmin Prodi dan penempatan instansi terverifikasi di Direktori Instansi.
- **Riwayat Keputusan & Penempatan**: Mendukung tindakan konfirmasi, minta perbaikan, penolakan dengan alasan, serta perubahan/pembatalan penempatan pasca-konfirmasi yang tercatat pada riwayat audit database.

### 3. Penilaian, Ekspor PDF, MBKM & Sertifikasi Digital
- **Grafik Statistik & Rekapitulasi**: Dashboard Koordinator/Admin dan Super Admin dilengkapi grafik visual persentase status PKN, peserta MBKM, mitra terverifikasi, dan antrean jurnal harian.
- **Ekspor Laporan PDF & CSV Profesional**: Generator laporan resmi berstandar institusi dengan `jsPDF` (banner UMM, kotak ringkasan metadata, daftar rekapitulasi terstruktur, dan penomoran halaman otomatis).
- **Program MBKM, Konversi 20 SKS & Sertifikat Digital**: Katalog program MBKM, pengajuan ekuivalensi mata kuliah hingga 20 SKS, Document Center, serta sertifikat kelulusan PDF lengkap dengan kode verifikasi keabsahan.

### 4. Konfigurasi Sistem & Antarmuka Responsif
- **Pengaturan Logo / Favicon Real-time (Super Admin)**: Super Admin dapat mengunggah logo/favicon langsung dari perangkat laptop maupun melalui tautan URL dengan pratinjau tab browser langsung dan sinkronisasi *real-time* ke Supabase.
- **Navigasi Modular & Clean URL**: Setiap menu sidebar diorganisasikan ke dalam foldernya masing-masing (`src/pages/<modul>`) lengkap dengan dukungan sinkronisasi URL dan *fallback routing* Vercel.

---

## Hak Akses & Peran Pengguna (RBAC)

| Role | ID Login | Ringkasan Hak Akses |
| :--- | :--- | :--- |
| **Super Admin** | Username | Kontrol penuh seluruh sistem, konfirmasi/validasi pendaftaran PKN & penempatan, manajemen pengguna & role, grafik statistik global, konfigurasi favicon/logo *real-time*, audit trail, dan utilitas skema SQL Supabase. |
| **Admin PKN / Koordinator** | NIP / NIDN | Verifikasi berkas PKN & MBKM, grafik statistik pelaksanaan, pengelolaan mitra instansi, monitoring jurnal/laporan, rekap nilai, konversi SKS, ekspor PDF/CSV, sertifikat, dan pengumuman. |
| **Dosen Pembimbing** | NIDN | Memantau mahasiswa bimbingan, verifikasi jurnal kegiatan harian, konsultasi bimbingan, review/revisi laporan akhir, dan input nilai akademik. |
| **Pembimbing Lapangan** | NIP / ID Mitra | Memantau mahasiswa binaan di instansi, meninjau aktivitas harian, memberikan catatan industri, dan mengisi penilaian lapangan. |
| **Mahasiswa** | NIM | Registrasi mandiri, pengajuan PKN kelompok (maks. 4 anggota) + scan KRS, akses tervalidasi untuk jurnal harian, bimbingan dosen, laporan akhir, nilai, MBKM, Document Center, dan sertifikat digital. |

---

## Arsitektur & Teknologi

| Lapisan | Teknologi | Kegunaan |
| :--- | :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8 | SPA modular berbasis folder per menu sidebar dengan *type-safety* penuh |
| **Styling & UI** | Tailwind CSS v4, Lucide React, Motion | Desain sistem akademik responsif, Light/Dark mode (`@custom-variant dark`), animasi halus |
| **Database & Realtime** | Supabase PostgreSQL (`@supabase/supabase-js`) | Penyimpanan relasional, *foreign keys*, *triggers* validasi PKN, RLS, dan sinkronisasi *real-time* |
| **Storage & Dokumen** | Supabase Storage, `jsPDF` | Penyimpanan scan KRS, surat balasan, laporan PDF, logo/favicon, avatar profil, dan ekspor PDF profesional |
| **Deployment & Edge** | Vercel (`vercel.json`, Serverless Function) | Hosting SPA dengan `cleanUrls`, rewrite seluruh rute sidebar, dan endpoint `/api/health` |

---

## Skema Database & Storage Supabase

Seluruh DDL database tersedia dalam satu skrip idempoten pada [`supabase/schema.sql`](./supabase/schema.sql) (dapat juga disalin/diunduh langsung dari modal **Supabase SQL Script** di dalam aplikasi):

- **20 Tabel Relasional**:
  `profiles`, `user_roles`, `academic_periods`, `companies`, `company_contacts`, `pkn_registrations`, `pkn_registration_history`, `mbkm_programs`, `mbkm_registrations`, `daily_logs`, `guidance_sessions`, `pkn_reports`, `assessment_components`, `assessments`, `course_conversions`, `certificates`, `notifications`, `announcements`, `activity_logs`, dan `system_settings` (termasuk kolom `favicon_url`).
- **Otomasi & Keamanan Database**: Trigger `handle_updated_at()`, trigger validasi mutasi pendaftaran (`validate_pkn_registration_mutation()`), trigger penguncian pengisian data Pelaksana PKN (`validate_pelaksana_pkn_child()`), kebijakan *Row Level Security (RLS)*, serta publikasi *real-time* seluruh 20 tabel ke `supabase_realtime`.
- **4 Bucket Storage**:
  `pkn-requirements` (KRS & surat penerimaan), `pkn-activities` (lampiran jurnal, logo/favicon, & avatar profil), `pkn-reports` (naskah laporan PKN), dan `mbkm-documents` (dokumen MBKM).

---

## Struktur Direktori (Per Modul Sidebar)

Setiap menu pada sidebar diorganisasikan ke dalam folder modul masing-masing di bawah `src/pages/` agar pemeliharaan kode terstruktur dan sinkron dengan rute URL di `vercel.json`:

```text
.
├── api/
│   └── health.ts                     # Vercel Serverless Function untuk cek konektivitas Supabase
├── public/
│   └── favicon.svg                   # Ikon vektor bawaan SIMPKN
├── src/
│   ├── components/
│   │   ├── auth/                     # Login, registrasi mahasiswa & reset kata sandi
│   │   ├── common/                   # Modal, Pagination, StatusBadge, ToastContainer & SqlMigrationModal
│   │   ├── layout/                   # AppLayout, collapsible Sidebar & Navbar
│   │   └── pkn/                      # PelaksanaAccessGate (penjaga akses tervalidasi Pelaksana PKN)
│   ├── pages/                        # Folder khusus per item navigasi Sidebar:
│   │   ├── dashboard/                # Dashboard Sistem / Koordinator / Pembimbing / Industri / Akademik
│   │   ├── pkn_registration/         # Pendaftaran & Verifikasi Konfirmasi PKN Prodi
│   │   ├── companies/                # Direktori Mitra & Instansi
│   │   ├── daily_logs/               # Jurnal Kegiatan Harian
│   │   ├── guidance/                 # Konsultasi Bimbingan Dosen
│   │   ├── reports/                  # Naskah Laporan Akhir & Revisi PKN
│   │   ├── assessments/              # Rubrik, Input Nilai & Hasil Rekap Nilai
│   │   ├── mbkm_programs/            # Katalog & Pendaftaran Program MBKM
│   │   ├── course_conversions/       # Pengajuan Ekuivalensi & Konversi 20 SKS
│   │   ├── documents/                # Document Center Terintegrasi
│   │   ├── certificates/             # Penerbitan & Unduh Sertifikat Digital PDF
│   │   ├── announcements/            # Pusat Pengumuman Resmi
│   │   ├── reports_export/           # Pusat Ekspor Laporan PDF Profesional & CSV
│   │   ├── admin_management/         # Manajemen Pengguna & Penugasan Pembimbing
│   │   ├── activity_logs/            # Audit Trail & Riwayat Aktivitas Sistem
│   │   ├── system_settings/          # Konfigurasi Sistem, Favicon/Logo & Parameter Akademik
│   │   └── profile_settings/         # Pengaturan Profil & Preferensi Tema Semua Role
│   ├── config/
│   │   └── navigation.ts             # Konfigurasi grup menu sidebar per role
│   ├── context/                      # AuthContext, ThemeContext, NotificationContext
│   ├── lib/
│   │   └── supabase.ts               # Inisialisasi client Supabase & normalisasi URL
│   ├── services/
│   │   └── db.ts                     # Layer akses data Supabase, validasi PKN, Storage & Realtime
│   ├── types/
│   │   └── database.ts               # Definisi tipe TypeScript seluruh entitas
│   ├── utils/
│   │   ├── favicon.ts                # Pengelola SVG & sinkronisasi favicon dokumen
│   │   └── pknAccess.ts              # Evaluator hak akses & status Pelaksana PKN
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── supabase/
│   └── schema.sql                    # Skrip DDL lengkap PostgreSQL, Trigger Validasi, RLS, Storage & Realtime
├── .env.example                      # Template variabel lingkungan
├── index.html
├── package.json
├── tsconfig.json
├── vercel.json                       # Konfigurasi cleanUrls, rewrite seluruh rute sidebar & cache headers
└── vite.config.ts
```

---

## Instalasi & Pengembangan Lokal

### Prasyarat
- **Node.js** v20+ (disarankan v22+)
- **npm** (atau **bun**)
- Proyek **Supabase** aktif

### Langkah Setup

1. **Pasang dependensi proyek**
   ```bash
   npm install
   ```

2. **Konfigurasi Environment Variables**
   Salin `.env.example` menjadi `.env` lalu isi kredensial Supabase proyek Anda:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-public-key
   ```

3. **Migrasi Database Supabase**
   - Buka **Supabase Dashboard → SQL Editor**.
   - Salin dan jalankan seluruh isi berkas [`supabase/schema.sql`](./supabase/schema.sql).

4. **Jalankan server pengembangan**
   ```bash
   npm run dev
   ```
   Aplikasi dapat diakses di `http://localhost:3000`.

---

## Panduan Deploy ke Vercel

Proyek ini sudah dikonfigurasi untuk langsung berjalan di **Vercel** melalui [`vercel.json`](./vercel.json) dan [`vite.config.ts`](./vite.config.ts) dengan dukungan `cleanUrls` dan *rewrite* otomatis untuk setiap rute folder sidebar (`/dashboard`, `/pkn_registration`, `/companies`, `/daily_logs`, `/guidance`, `/reports`, `/assessments`, `/mbkm_programs`, `/course_conversions`, `/documents`, `/certificates`, `/announcements`, `/reports_export`, `/admin_management`, `/activity_logs`, `/system_settings`, `/profile_settings`).

1. Hubungkan repositori ke **Vercel** (*Framework Preset*: `Vite`, *Build Command*: `npm run build`, *Output Directory*: `dist`).
2. Tambahkan Environment Variables di **Vercel Dashboard → Settings → Environment Variables**:
   - `VITE_SUPABASE_URL` — URL proyek Supabase (`https://ravyjxtnrzvbcwpfumea.supabase.co`)
   - `VITE_SUPABASE_ANON_KEY` — Public `anon` key Supabase *(jangan gunakan `service_role` key pada frontend)*
   > *Catatan*: Build Vite juga mendukung variabel bawaan integrasi Supabase-Vercel seperti `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_URL` serta membersihkan tanda kutip maupun akhiran `/rest/v1/` secara otomatis.
3. Deploy proyek. Setelah selesai, verifikasi konektivitas database dari server Vercel dengan membuka endpoint [https://simpkn-pro-edition.vercel.app/api/health](https://simpkn-pro-edition.vercel.app/api/health) (`https://<domain-vercel-anda>/api/health`).
   Respons `{"ok": true, ...}` menandakan Vercel terhubung penuh ke database Supabase.

---

## Skrip NPM

| Perintah | Deskripsi |
| :--- | :--- |
| `npm run dev` | Menjalankan server pengembangan Vite pada port `3000` |
| `npm run build` | Membangun bundel produksi ke direktori `dist/` |
| `npm run preview` | Menjalankan pratinjau hasil build produksi secara lokal |
| `npm run lint` | Memeriksa validitas tipe TypeScript (`tsc --noEmit`) |
| `npm run clean` | Membersihkan artefak hasil build (`dist/`) |

---

## Daftar Pustaka

1. **Program Studi Informatika Universitas Muhammadiyah Malang.** (2024). *Buku Pedoman Pelaksanaan Praktik Kerja Nyata (PKN) & Tugas Akhir Program Studi Informatika Fakultas Teknik UMM*. Malang: Universitas Muhammadiyah Malang.
2. **Kementerian Pendidikan, Kebudayaan, Riset, dan Teknologi Republik Indonesia.** (2020). *Buku Panduan Merdeka Belajar - Kampus Merdeka (MBKM)*. Jakarta: Direktorat Jenderal Pendidikan Tinggi Kemendikbudristek.
3. **Meta Open Source.** (2025). *React Documentation: Modern UI Library for Web Interfaces (v19)*. Diakses dari [https://react.dev/](https://react.dev/)
4. **Microsoft Corporation.** (2025). *TypeScript Handbook & Compiler Reference (v5+)*. Diakses dari [https://www.typescriptlang.org/docs/](https://www.typescriptlang.org/docs/)
5. **VoidZero / Vite Contributors.** (2025). *Vite Next Generation Frontend Tooling Documentation*. Diakses dari [https://vitejs.dev/guide/](https://vitejs.dev/guide/)
6. **Tailwind Labs.** (2025). *Tailwind CSS v4 Documentation & Utility-First Styling Architecture*. Diakses dari [https://tailwindcss.com/docs](https://tailwindcss.com/docs)
7. **Supabase Inc.** (2025). *Supabase Docs: PostgreSQL Database, Row Level Security (RLS), Realtime Subscriptions & Storage*. Diakses dari [https://supabase.com/docs](https://supabase.com/docs)
8. **Vercel Inc.** (2025). *Vercel Project Configuration (`vercel.json`) & Serverless Functions Reference*. Diakses dari [https://vercel.com/docs/projects/project-configuration](https://vercel.com/docs/projects/project-configuration)
9. **Parallax / jsPDF Contributors.** (2025). *jsPDF Client-Side JavaScript PDF Generation Documentation*. Diakses dari [https://artskydj.github.io/jsPDF/docs/](https://artskydj.github.io/jsPDF/docs/)
10. **Lucide Contributors.** (2025). *Lucide React: Consistent Open-Source SVG Icon Library*. Diakses dari [https://lucide.dev/guide/packages/lucide-react](https://lucide.dev/guide/packages/lucide-react)
