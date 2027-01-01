import React, { useState, useEffect } from 'react';
import { dbService } from '../../services/db';
import { PKNRegistration, MBKMRegistration, Company, Assessment } from '../../types/database';
import { useNotifications } from '../../context/NotificationContext';
import { jsPDF } from 'jspdf';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Search,
  CheckCircle2,
  Building2,
  Calendar
} from 'lucide-react';

export const ExportReportsView: React.FC = () => {
  const { showToast } = useNotifications();

  const [pknList, setPknList] = useState<PKNRegistration[]>([]);
  const [mbkmList, setMbkmList] = useState<MBKMRegistration[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);

  const [reportType, setReportType] = useState<'pkn' | 'mbkm' | 'companies' | 'assessments'>('pkn');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    const fetchData = async () => {
      const [pkn, mbkm, comps, assess] = await Promise.all([
        dbService.getPKNRegistrations(),
        dbService.getMBKMRegistrations(),
        dbService.getCompanies(),
        dbService.getAssessments(),
      ]);
      setPknList(pkn);
      setMbkmList(mbkm);
      setCompanies(comps);
      setAssessments(assess);
    };
    fetchData();
  }, []);

  // Export to CSV
  const handleExportCSV = () => {
    let headers: string[] = [];
    let rows: any[] = [];
    let filename = `laporan_${reportType}_${new Date().toISOString().split('T')[0]}.csv`;

    if (reportType === 'pkn') {
      headers = ['NIM', 'Nama Mahasiswa', 'IPK', 'Instansi', 'Dosen Pembimbing', 'Pembimbing Lapangan', 'Mulai', 'Selesai', 'Status'];
      rows = pknList.map(r => [
        `"${r.student_nim}"`,
        `"${r.student_name}"`,
        r.student_gpa,
        `"${r.company_name}"`,
        `"${r.lecturer_name || '-'}"`,
        `"${r.field_supervisor_name || '-'}"`,
        r.start_date,
        r.end_date,
        r.status
      ]);
    } else if (reportType === 'mbkm') {
      headers = ['NIM', 'Nama Mahasiswa', 'Program MBKM', 'Mitra', 'Mulai', 'Selesai', 'Status'];
      rows = mbkmList.map(r => [
        `"${r.student_nim}"`,
        `"${r.student_name}"`,
        `"${r.program_title}"`,
        `"${r.partner_name}"`,
        r.start_date,
        r.end_date,
        r.status
      ]);
    } else if (reportType === 'companies') {
      headers = ['Nama Instansi', 'Sektor', 'Kota', 'Email', 'Telepon', 'Rekomendasi'];
      rows = companies.map(c => [
        `"${c.name}"`,
        `"${c.industry_sector}"`,
        `"${c.city}"`,
        `"${c.email}"`,
        `"${c.phone}"`,
        c.is_recommended ? 'Ya' : 'Tidak'
      ]);
    } else {
      headers = ['NIM', 'Nama Mahasiswa', 'Penilai', 'Peran', 'Total Nilai', 'Tanggal'];
      rows = assessments.map(a => [
        `"${a.student_nim}"`,
        `"${a.student_name}"`,
        `"${a.evaluator_name}"`,
        a.evaluator_role,
        a.total_score,
        a.submitted_at
      ]);
    }

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast('success', 'Ekspor CSV Berhasil', `File ${filename} telah diunduh.`);
  };

  // Export to PDF
  const handleExportPDF = () => {
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = 210;
      const pageHeight = 297;
      const margin = 14;
      const contentWidth = pageWidth - (margin * 2);

      let y = 18;

      // Header Banner
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, pageWidth, 34, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(255, 255, 255);
      doc.text('UNIVERSITAS MUHAMMADIYAH MALANG', margin, 12);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(203, 213, 225);
      doc.text('Fakultas Teknik · Program Studi Informatika (Terakreditasi Unggul)', margin, 18);
      doc.text(`LAPORAN REKAPITULASI RESMI (${reportType.toUpperCase()})`, margin, 26);

      y = 44;

      // Metadata summary box
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(margin, y, contentWidth, 16, 2, 2, 'F');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(`Tanggal Cetak: ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, margin + 4, y + 6);
      doc.text(`Total Data: ${reportType === 'pkn' ? pknList.length : reportType === 'mbkm' ? mbkmList.length : reportType === 'companies' ? companies.length : assessments.length} Record`, margin + 4, y + 11);
      doc.text(`Sistem: SIMPKN & MBKM Pro Edition`, pageWidth - margin - 4, y + 6, { align: 'right' });

      y += 24;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(`Daftar Detail Rekapitulasi ${reportType.toUpperCase()}`, margin, y);
      y += 6;

      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.5);
      doc.line(margin, y, pageWidth - margin, y);
      y += 6;

      doc.setFontSize(9);

      if (reportType === 'pkn') {
        pknList.forEach((r, i) => {
          if (y > pageHeight - 25) {
            doc.addPage();
            y = 20;
          }
          doc.setFillColor(248, 250, 252);
          doc.roundedRect(margin, y - 4, contentWidth, 16, 1, 1, 'F');

          doc.setFont('helvetica', 'bold');
          doc.setTextColor(15, 23, 42);
          doc.text(`${i + 1}. ${r.student_name} (NIM: ${r.student_nim})`, margin + 2, y);
          
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(71, 85, 105);
          doc.text(`Status: ${r.status.toUpperCase()} · IPK: ${r.student_gpa}`, pageWidth - margin - 2, y, { align: 'right' });

          doc.text(`Instansi: ${r.company_name} | Dosen: ${r.lecturer_name || 'Belum ditugaskan'}`, margin + 2, y + 5);
          doc.text(`Periode: ${r.start_date} s/d ${r.end_date}`, margin + 2, y + 10);

          y += 18;
        });
      } else if (reportType === 'mbkm') {
        mbkmList.forEach((r, i) => {
          if (y > pageHeight - 25) {
            doc.addPage();
            y = 20;
          }
          doc.setFillColor(248, 250, 252);
          doc.roundedRect(margin, y - 4, contentWidth, 16, 1, 1, 'F');

          doc.setFont('helvetica', 'bold');
          doc.setTextColor(15, 23, 42);
          doc.text(`${i + 1}. ${r.student_name} (${r.student_nim})`, margin + 2, y);

          doc.setFont('helvetica', 'normal');
          doc.setTextColor(71, 85, 105);
          doc.text(`Status: ${r.status}`, pageWidth - margin - 2, y, { align: 'right' });

          doc.text(`Program: ${r.program_title} | Mitra: ${r.partner_name}`, margin + 2, y + 5);
          doc.text(`Pelaksanaan: ${r.start_date} s/d ${r.end_date}`, margin + 2, y + 10);

          y += 18;
        });
      } else if (reportType === 'companies') {
        companies.forEach((c, i) => {
          if (y > pageHeight - 25) {
            doc.addPage();
            y = 20;
          }
          doc.setFillColor(248, 250, 252);
          doc.roundedRect(margin, y - 4, contentWidth, 16, 1, 1, 'F');

          doc.setFont('helvetica', 'bold');
          doc.setTextColor(15, 23, 42);
          doc.text(`${i + 1}. ${c.name} (${c.city}, ${c.province})`, margin + 2, y);

          doc.setFont('helvetica', 'normal');
          doc.setTextColor(71, 85, 105);
          doc.text(`Sektor: ${c.industry_sector}`, pageWidth - margin - 2, y, { align: 'right' });

          doc.text(`Kontak Email: ${c.email} | Telp: ${c.phone}`, margin + 2, y + 5);
          doc.text(`Status Mitra: ${c.is_recommended ? 'Rekomendasi Unggulan' : 'Mitra Terdaftar'}`, margin + 2, y + 10);

          y += 18;
        });
      } else {
        assessments.forEach((a, i) => {
          if (y > pageHeight - 25) {
            doc.addPage();
            y = 20;
          }
          doc.setFillColor(248, 250, 252);
          doc.roundedRect(margin, y - 4, contentWidth, 16, 1, 1, 'F');

          doc.setFont('helvetica', 'bold');
          doc.setTextColor(15, 23, 42);
          doc.text(`${i + 1}. ${a.student_name} (${a.student_nim})`, margin + 2, y);

          doc.setFont('helvetica', 'normal');
          doc.setTextColor(71, 85, 105);
          doc.text(`Nilai Total: ${a.total_score}`, pageWidth - margin - 2, y, { align: 'right' });

          doc.text(`Penilai: ${a.evaluator_name} (${a.evaluator_role})`, margin + 2, y + 5);
          doc.text(`Waktu Penilaian: ${new Date(a.submitted_at).toLocaleDateString('id-ID')}`, margin + 2, y + 10);

          y += 18;
        });
      }

      // Footer page numbers
      const pageCount = doc.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(`SIMPKN & MBKM Informatika UMM · Halaman ${i} dari ${pageCount}`, pageWidth / 2, pageHeight - 10, { align: 'center' });
      }

      doc.save(`rekap_resmi_${reportType}_${new Date().toISOString().split('T')[0]}.pdf`);
      showToast('success', 'PDF Profesional Diunduh', 'Dokumen rekapitulasi laporan PDF resmi telah berhasil dihasilkan.');
    } catch {
      showToast('error', 'Gagal Ekspor PDF', 'Terjadi kendala saat merender dokumen PDF.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Pusat Laporan Eksekutif & Ekspor Data
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Unduh rekapitulasi nilai, statistik mahasiswa PKN, peserta MBKM, dan direktori instansi
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCSV}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-xl transition-colors flex items-center gap-2 shadow-xs"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Ekspor CSV / Excel</span>
          </button>
          <button
            onClick={handleExportPDF}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-xl hover:bg-slate-800 transition-colors flex items-center gap-2 shadow-xs"
          >
            <FileText className="w-4 h-4" />
            <span>Ekspor PDF Resmi</span>
          </button>
        </div>
      </div>

      {/* Select Report Type */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { id: 'pkn', label: 'Peserta & Status PKN', count: pknList.length },
          { id: 'mbkm', label: 'Program MBKM', count: mbkmList.length },
          { id: 'companies', label: 'Direktori Instansi', count: companies.length },
          { id: 'assessments', label: 'Rekapitulasi Nilai', count: assessments.length },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setReportType(tab.id as any)}
            className={`p-4 rounded-2xl border text-left transition-all ${
              reportType === tab.id
                ? 'border-slate-900 dark:border-slate-100 bg-slate-50 dark:bg-slate-800/60 shadow-xs'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
            }`}
          >
            <span className="text-xs text-slate-500 block">{tab.label}</span>
            <div className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-1">
              {tab.count} data
            </div>
          </button>
        ))}
      </div>

      {/* Preview Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Pratinjau Data Laporan ({reportType.toUpperCase()})
          </h3>
          <span className="text-xs text-slate-400 font-mono">
            Siap diekspor ke CSV atau PDF
          </span>
        </div>

        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 sticky top-0 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-semibold">No</th>
                <th className="py-3 px-4 font-semibold">Identitas Utama</th>
                <th className="py-3 px-4 font-semibold">Keterangan / Instansi</th>
                <th className="py-3 px-4 font-semibold">Status / Nilai</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {reportType === 'pkn' && pknList.map((r, i) => (
                <tr key={r.id}>
                  <td className="py-3 px-4 font-mono">{i + 1}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                    {r.student_name} <span className="text-slate-400 font-mono">({r.student_nim})</span>
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                    {r.company_name} · Periode: {r.start_date} s/d {r.end_date}
                  </td>
                  <td className="py-3 px-4 font-mono font-medium">{r.status}</td>
                </tr>
              ))}
              {reportType === 'mbkm' && mbkmList.map((r, i) => (
                <tr key={r.id}>
                  <td className="py-3 px-4 font-mono">{i + 1}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                    {r.student_name} <span className="text-slate-400 font-mono">({r.student_nim})</span>
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                    {r.program_title} ({r.partner_name})
                  </td>
                  <td className="py-3 px-4 font-mono font-medium">{r.status}</td>
                </tr>
              ))}
              {reportType === 'companies' && companies.map((c, i) => (
                <tr key={c.id}>
                  <td className="py-3 px-4 font-mono">{i + 1}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                    {c.name}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                    {c.industry_sector} · {c.city} ({c.email})
                  </td>
                  <td className="py-3 px-4 font-mono font-medium">{c.is_recommended ? 'Unggulan' : 'Terdaftar'}</td>
                </tr>
              ))}
              {reportType === 'assessments' && assessments.map((a, i) => (
                <tr key={a.id}>
                  <td className="py-3 px-4 font-mono">{i + 1}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                    {a.student_name} <span className="text-slate-400 font-mono">({a.student_nim})</span>
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                    Penilai: {a.evaluator_name} ({a.evaluator_role})
                  </td>
                  <td className="py-3 px-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">{a.total_score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
