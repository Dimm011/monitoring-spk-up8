import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatRupiah, formatTanggal, getContractStatus, getKategoriPekerjaan } from './statusHelper';

/**
 * Ekspor seluruh data dashboard ke file Excel (.xlsx) multi-sheet
 */
export function exportToExcel(spkUp8List, spkPeralihanList, refDateStr, summaryRekap) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Ringkasan Eksekutif
  const statusCounts = { ACTIVE: 0, CRITICAL_H7: 0, WARNING_H30: 0, EXPIRED: 0, PROSES: 0, NOTA_DINAS: 0, BELUM_LENGKAP: 0 };
  let totalNilaiUp8 = 0;
  spkUp8List.forEach((item) => {
    const st = getContractStatus(item, refDateStr);
    statusCounts[st.code] = (statusCounts[st.code] || 0) + 1;
    totalNilaiUp8 += Number(item.nilaiSpk) || 0;
  });

  const summaryRows = [
    ['LAPORAN MONITORING SPK PLN ELECTRICITY SERVICES UP 8 SUMBAGUT'],
    ['Tanggal Acuan Monitoring', refDateStr],
    [''],
    ['RINGKASAN STATUS MASA BERLAKU SPK UP 8'],
    ['Total Dokumen SPK UP 8', spkUp8List.length],
    ['Total Nilai Kontrak SPK UP 8', totalNilaiUp8],
    ['SPK Aktif Aman (> 30 Hari)', statusCounts.ACTIVE],
    ['SPK KRITIS H-7 (<= 7 Hari Mau Off)', statusCounts.CRITICAL_H7],
    ['SPK Perhatian H-30 (8 - 30 Hari)', statusCounts.WARNING_H30],
    ['SPK Selesai', statusCounts.EXPIRED],
    ['Dalam Proses SPK / Nota Dinas', statusCounts.PROSES + statusCounts.NOTA_DINAS],
    ['Data Tanggal Kosong', statusCounts.BELUM_LENGKAP],
    [''],
    ['REKAP ANGGARAN & PRK (DATA UTAMA)'],
    ['Sumber Data', 'PRK / Pos', 'Kategori', 'Jumlah Kontrak', 'Total Nilai (Rp)'],
    ...summaryRekap.peralihan.prk.map((p) => ['Peralihan UP6 -> UP8', p.kode, p.kategori, p.jumlah, p.nilai]),
    ...summaryRekap.up8.prk.map((p) => ['SPK UP 8', p.kode, p.kategori, p.jumlah, p.nilai]),
    ['GRAND TOTAL', 'ALL', 'Alker + Kendaraan + Subkon', '', summaryRekap.grandTotal.total],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 32 }, { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'RINGKASAN_EKSEKUTIF');

  // Sheet 2: Alert Kontrak Aktif & H-7 / H-30
  const alertItems = spkUp8List
    .map((item) => ({ item, st: getContractStatus(item, refDateStr) }))
    .filter(({ st }) => ['CRITICAL_H7', 'WARNING_H30', 'ACTIVE'].includes(st.code))
    .sort((a, b) => (a.st.sisaHari ?? 9999) - (b.st.sisaHari ?? 9999));

  const alertRows = alertItems.map(({ item, st }) => ({
    'No': item.no,
    'Status Peringatan': st.label,
    'Sisa Hari': st.sisaHari,
    'Nomor SPK': item.nomorSpk,
    'Kode Anggaran': item.kodeAnggaran,
    'Vendor / Mitra': item.vendor || '-',
    'Uraian Pekerjaan': item.uraian,
    'Nilai SPK (Rp)': item.nilaiSpk || 0,
    'Tgl Mulai': item.mulai || '-',
    'Tgl Berakhir': item.berakhir || '-',
    'Keterangan': item.keterangan || '-',
  }));
  const wsAlert = XLSX.utils.json_to_sheet(alertRows.length ? alertRows : [{ Info: 'Tidak ada SPK aktif' }]);
  wsAlert['!cols'] = [
    { wch: 5 }, { wch: 24 }, { wch: 10 }, { wch: 30 }, { wch: 18 },
    { wch: 30 }, { wch: 50 }, { wch: 18 }, { wch: 13 }, { wch: 13 }, { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAlert, 'ALERT_SPK_AKTIF_H7');

  // Sheet 3: Data Lengkap SPK UP8
  const up8Rows = spkUp8List.map((item) => {
    const st = getContractStatus(item, refDateStr);
    const nilai = Number(item.nilaiSpk) || 0;
    const dpp = item.dpp !== undefined && item.dpp !== '' ? Number(item.dpp) : Math.round(nilai / 1.11);
    const ppn = item.ppn !== undefined && item.ppn !== '' ? Number(item.ppn) : nilai - dpp;
    return {
      'NO': item.no,
      'UL': item.ul || '-',
      'KODE ANGGARAN': item.kodeAnggaran || '-',
      'JENIS': item.jenisAnggaran || '-',
      'KATEGORI': getKategoriPekerjaan(item),
      'NOMOR SPK': item.nomorSpk,
      'URAIAN PEKERJAAN': item.uraian,
      'MITRA/VENDOR': item.vendor || '-',
      'DPP (Rp)': dpp,
      'PPN (Rp)': ppn,
      'NILAI SPK (Rp)': nilai,
      'MULAI': item.mulai || '-',
      'BERAKHIR': item.berakhir || '-',
      'SISA HARI': st.sisaHari !== null ? st.sisaHari : '-',
      'STATUS WARNA': st.label,
      'PROGRES LAKDAN': item.progresLakdan || '-',
      'KETERANGAN': item.keterangan || '-',
      'CATATAN': item.catatan || '-',
    };
  });
  const wsUp8 = XLSX.utils.json_to_sheet(up8Rows);
  wsUp8['!cols'] = [
    { wch: 5 }, { wch: 16 }, { wch: 18 }, { wch: 8 }, { wch: 22 }, { wch: 30 },
    { wch: 55 }, { wch: 30 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 13 }, { wch: 13 },
    { wch: 10 }, { wch: 24 }, { wch: 15 }, { wch: 18 }, { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsUp8, 'DATA_SPK_UP8');

  // Sheet 4: Data SPK Peralihan UP6 -> UP8
  const peralihanRows = spkPeralihanList.map((item) => {
    const st = getContractStatus(item, refDateStr);
    return {
      'NO': item.no,
      'NOMOR SPK': item.nomorSpk,
      'PERIHAL KERJAAN': item.perihal,
      'UNIT LAYANAN': item.unitLayanan,
      'VENDOR': item.vendor,
      'POS ANGGARAN': item.posAnggaran || '-',
      'NILAI KONTRAK (Rp)': item.nilaiKontrak || 0,
      'NILAI TAGIHAN UP8 (Rp)': item.nilaiTagihan || 0,
      'BEBAN UP6 (Rp)': item.up6 || 0,
      'MULAI': item.mulai || '-',
      'BERAKHIR': item.berakhir || '-',
      'STATUS MASA BERLAKU': st.label,
      'NO AMANDEMEN': item.amdManual || '-',
      'STATUS AMD': item.statusAmd || '-',
      'KETERANGAN': item.keterangan || '-',
    };
  });
  const wsPeralihan = XLSX.utils.json_to_sheet(peralihanRows);
  wsPeralihan['!cols'] = [
    { wch: 5 }, { wch: 32 }, { wch: 50 }, { wch: 24 }, { wch: 30 },
    { wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 13 },
    { wch: 13 }, { wch: 22 }, { wch: 30 }, { wch: 22 }, { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsPeralihan, 'SPK_PERALIHAN_UP6_UP8');

  // Sheet 5: Rekap Vendor
  const vendorMap = new Map();
  spkUp8List.forEach((item) => {
    const v = (item.vendor || 'TIDAK DIKETAHUI').trim().toUpperCase();
    const prev = vendorMap.get(v) || { vendor: v, jumlahSpk: 0, totalNilai: 0, aktif: 0, kritisH7: 0 };
    const st = getContractStatus(item, refDateStr);
    prev.jumlahSpk += 1;
    prev.totalNilai += Number(item.nilaiSpk) || 0;
    if (['ACTIVE', 'WARNING_H30', 'CRITICAL_H7'].includes(st.code)) prev.aktif += 1;
    if (st.code === 'CRITICAL_H7') prev.kritisH7 += 1;
    vendorMap.set(v, prev);
  });
  const vendorRows = Array.from(vendorMap.values())
    .sort((a, b) => b.totalNilai - a.totalNilai)
    .map((v, idx) => ({
      'No': idx + 1,
      'Nama Vendor / Mitra': v.vendor,
      'Jumlah SPK': v.jumlahSpk,
      'SPK Aktif': v.aktif,
      'SPK Kritis H-7': v.kritisH7,
      'Total Nilai Kontrak (Rp)': v.totalNilai,
    }));
  const wsVendor = XLSX.utils.json_to_sheet(vendorRows);
  wsVendor['!cols'] = [{ wch: 5 }, { wch: 36 }, { wch: 12 }, { wch: 12 }, { wch: 15 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsVendor, 'REKAP_VENDOR');

  XLSX.writeFile(wb, `Monitoring_SPK_UP8_${refDateStr}.xlsx`);
}

/**
 * Ekspor Laporan Eksekutif ke PDF (.pdf) lengkap dengan Warning H-7 & Kode Warna
 */
export function exportToPDF(spkUp8List, refDateStr, filterLabel = 'Semua Data SPK UP 8') {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  // Header Banner
  doc.setFillColor(12, 74, 110); // PLN Deep Blue
  doc.rect(0, 0, 297, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('MONITORING REALISASI PENGADAAN & KONTROL SPK — PLN UP 8 SUMBAGUT', 14, 11);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Tanggal Acuan: ${formatTanggal(refDateStr)}   |   Cakupan: ${filterLabel}   |   Total Data: ${spkUp8List.length} SPK`, 14, 19);

  // Hitung ringkasan status
  let totalNilai = 0;
  let aktifAman = 0;
  let warningH30 = 0;
  let kritisH7 = 0;
  let expired = 0;
  const criticalAndWarningRows = [];

  spkUp8List.forEach((item) => {
    totalNilai += Number(item.nilaiSpk) || 0;
    const st = getContractStatus(item, refDateStr);
    if (st.code === 'ACTIVE') aktifAman += 1;
    else if (st.code === 'WARNING_H30') {
      warningH30 += 1;
      criticalAndWarningRows.push({ item, st });
    } else if (st.code === 'CRITICAL_H7') {
      kritisH7 += 1;
      criticalAndWarningRows.push({ item, st });
    } else if (st.code === 'EXPIRED') expired += 1;
  });

  // KPI Summary Strip
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Total Nilai: ${formatRupiah(totalNilai)}   |   Aktif Aman (>30hr): ${aktifAman}   |   Waspada (H-30): ${warningH30}   |   KRITIS (H-7 Mau Off): ${kritisH7}   |   Selesai: ${expired}`,
    14,
    33
  );

  let startY = 38;

  // Bagian Peringatan Kritis (H-7 & H-30) jika ada
  if (criticalAndWarningRows.length > 0) {
    criticalAndWarningRows.sort((a, b) => (a.st.sisaHari ?? 99) - (b.st.sisaHari ?? 99));
    doc.setFontSize(10.5);
    doc.setTextColor(185, 28, 28);
    doc.text(`PERINGATAN MASA BERLAKU SPK (KRITIS H-7 & WASPADA H-30): ${criticalAndWarningRows.length} SPK`, 14, startY);

    autoTable(doc, {
      startY: startY + 3,
      head: [['No', 'Status Peringatan', 'Nomor SPK', 'Vendor / Mitra', 'Uraian Pekerjaan', 'Berakhir', 'Nilai SPK']],
      body: criticalAndWarningRows.map(({ item, st }) => [
        item.no,
        st.label,
        item.nomorSpk,
        item.vendor || '-',
        item.uraian.slice(0, 75) + (item.uraian.length > 75 ? '...' : ''),
        formatTanggal(item.berakhir),
        formatRupiah(item.nilaiSpk),
      ]),
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [185, 28, 28], textColor: 255, fontStyle: 'bold' },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 1) {
          const text = String(data.cell.raw || '');
          if (text.includes('KRITIS') || text.includes('OFF HARI INI')) {
            data.cell.styles.fillColor = [254, 226, 226];
            data.cell.styles.textColor = [185, 28, 28];
            data.cell.styles.fontStyle = 'bold';
          } else {
            data.cell.styles.fillColor = [254, 243, 199];
            data.cell.styles.textColor = [180, 83, 9];
            data.cell.styles.fontStyle = 'bold';
          }
        }
      },
      margin: { left: 14, right: 14 },
    });

    startY = doc.lastAutoTable.finalY + 8;
  }

  // Tabel Utama Data SPK
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('DAFTAR LENGKAP DATA SPK', 14, startY);

  autoTable(doc, {
    startY: startY + 3,
    head: [['No', 'Kode', 'Nomor SPK', 'Vendor / Mitra', 'Uraian Pekerjaan', 'Mulai', 'Berakhir', 'Status', 'Nilai SPK']],
    body: spkUp8List.map((item) => {
      const st = getContractStatus(item, refDateStr);
      return [
        item.no,
        (item.kodeAnggaran || '-').split(' ')[0],
        item.nomorSpk,
        item.vendor || '-',
        item.uraian.slice(0, 60) + (item.uraian.length > 60 ? '...' : ''),
        formatTanggal(item.mulai),
        formatTanggal(item.berakhir),
        st.shortLabel,
        formatRupiah(item.nilaiSpk),
      ];
    }),
    styles: { fontSize: 7, cellPadding: 1.8 },
    headStyles: { fillColor: [12, 74, 110], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 7) {
        const val = String(data.cell.raw || '');
        if (val.includes('Kritis') || val.includes('OFF')) {
          data.cell.styles.fillColor = [254, 226, 226];
          data.cell.styles.textColor = [185, 28, 28];
          data.cell.styles.fontStyle = 'bold';
        } else if (val.includes('Waspada')) {
          data.cell.styles.fillColor = [254, 243, 199];
          data.cell.styles.textColor = [180, 83, 9];
          data.cell.styles.fontStyle = 'bold';
        } else if (val.includes('Aktif')) {
          data.cell.styles.fillColor = [209, 250, 229];
          data.cell.styles.textColor = [4, 120, 87];
          data.cell.styles.fontStyle = 'bold';
        } else if (val.includes('Selesai')) {
          data.cell.styles.fillColor = [241, 245, 249];
          data.cell.styles.textColor = [100, 116, 139];
        }
      }
    },
    margin: { left: 14, right: 14 },
  });

  doc.save(`Laporan_Monitoring_SPK_UP8_${refDateStr}.pdf`);
}

/**
 * Import data SPK baru dari file Excel (.xlsx/.xls) atau CSV
 */
export async function importFromExcel(file) {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames.find((n) => n.toUpperCase().includes('UP8')) || wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '' });

  const parsed = rawRows
    .filter((r) => r['NOMOR SPK'] || r['Nomor SPK'] || r['SPK'] || r['URAIAN PEKERJAAN'])
    .map((r, idx) => {
      const nilaiRaw = r['NILAI SPK (Rp)'] ?? r['NILAI SPK'] ?? r['Nilai SPK (Rp)'] ?? r['NILAI KONTRAK'] ?? 0;
      const nilaiNum = typeof nilaiRaw === 'number' ? nilaiRaw : Number(String(nilaiRaw).replace(/[^0-9]/g, '')) || 0;
      return {
        id: `IMP-${Date.now()}-${idx + 1}`,
        no: Number(r['NO'] || r['No'] || idx + 1),
        kodeAnggaran: String(r['KODE ANGGARAN'] || r['Kode Anggaran'] || ''),
        jenisAnggaran: String(r['JENIS'] || r['JENIS ANGGARAN'] || 'AO'),
        uraian: String(r['URAIAN PEKERJAAN'] || r['Uraian Pekerjaan'] || r['PERIHAL KERJAAN'] || ''),
        vendor: String(r['MITRA/VENDOR'] || r['Vendor / Mitra'] || r['NAMA VENDOR'] || ''),
        nomorSpk: String(r['NOMOR SPK'] || r['Nomor SPK'] || r['SPK'] || ''),
        nilaiSpk: nilaiNum,
        mulai: normalizeExcelDate(r['MULAI'] || r['Tgl Mulai'] || r['TANGGAL AWAL KONTRAK']),
        berakhir: normalizeExcelDate(r['BERAKHIR'] || r['Tgl Berakhir'] || r['TANGGAL AKHIR KONTRAK']),
        progresLakdan: String(r['PROGRES LAKDAN'] || 'SELESAI SPK'),
        keterangan: String(r['KETERANGAN'] || r['Keterangan'] || ''),
        catatan: String(r['CATATAN'] || ''),
      };
    });

  return parsed;
}

function normalizeExcelDate(val) {
  if (!val || val === '-') return '';
  if (typeof val === 'number') {
    const d = XLSX.SSF.parse_date_code(val);
    if (d) {
      const mm = String(d.m).padStart(2, '0');
      const dd = String(d.d).padStart(2, '0');
      return `${d.y}-${mm}-${dd}`;
    }
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return '';
}

/**
 * Ekspor 1 baris SPK ke CSV
 */
export function exportSingleSpkCsv(item, refDateStr) {
  const st = getContractStatus(item, refDateStr);
  const nilai = Number(item.nilaiSpk) || 0;
  const dpp = item.dpp !== undefined && item.dpp !== '' ? Number(item.dpp) : Math.round(nilai / 1.11);
  const ppn = item.ppn !== undefined && item.ppn !== '' ? Number(item.ppn) : nilai - dpp;
  const headers = ['No', 'UL', 'Nomor SPK', 'Kode Anggaran', 'Jenis Anggaran', 'Uraian Pekerjaan', 'Vendor', 'DPP (Rp)', 'PPN (Rp)', 'Nilai SPK (Rp)', 'Mulai', 'Berakhir', 'Status', 'Progres Lakdan', 'Keterangan', 'Catatan'];
  const values = [
    item.no,
    item.ul || '-',
    item.nomorSpk,
    item.kodeAnggaran || '-',
    item.jenisAnggaran || '-',
    item.uraian || '-',
    item.vendor || '-',
    dpp,
    ppn,
    nilai,
    item.mulai || '-',
    item.berakhir || '-',
    st.label,
    item.progresLakdan || '-',
    item.keterangan || '-',
    item.catatan || '-',
  ];
  const csv = [
    headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(','),
    values.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(item.nomorSpk || 'SPK').replace(/[/\\?%*:|"<>]/g, '_')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Ekspor 1 baris SPK ke Excel (.xlsx)
 */
export function exportSingleSpkExcel(item, refDateStr) {
  const st = getContractStatus(item, refDateStr);
  const nilai = Number(item.nilaiSpk) || 0;
  const dpp = item.dpp !== undefined && item.dpp !== '' ? Number(item.dpp) : Math.round(nilai / 1.11);
  const ppn = item.ppn !== undefined && item.ppn !== '' ? Number(item.ppn) : nilai - dpp;
  const row = [{
    'No': item.no,
    'UL': item.ul || '-',
    'Nomor SPK': item.nomorSpk,
    'Kode Anggaran': item.kodeAnggaran || '-',
    'Jenis Anggaran': item.jenisAnggaran || '-',
    'Uraian Pekerjaan': item.uraian || '-',
    'Vendor / Mitra': item.vendor || '-',
    'DPP (Rp)': dpp,
    'PPN (Rp)': ppn,
    'Nilai SPK (Rp)': nilai,
    'Mulai': item.mulai || '-',
    'Berakhir': item.berakhir || '-',
    'Status': st.label,
    'Progres Lakdan': item.progresLakdan || '-',
    'Keterangan': item.keterangan || '-',
    'Catatan': item.catatan || '-',
  }];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(row);
  ws['!cols'] = [
    { wch: 5 }, { wch: 30 }, { wch: 18 }, { wch: 12 }, { wch: 50 },
    { wch: 28 }, { wch: 18 }, { wch: 13 }, { wch: 13 }, { wch: 22 }, { wch: 15 }, { wch: 18 }, { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'DETAIL_SPK');
  XLSX.writeFile(wb, `${(item.nomorSpk || 'SPK').replace(/[/\\?%*:|"<>]/g, '_')}.xlsx`);
}
