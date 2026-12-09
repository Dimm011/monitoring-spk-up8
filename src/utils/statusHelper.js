// Helper untuk format angka, tanggal, klasifikasi kategori, dan logika kode warna SPK

export function formatRupiah(amount) {
  const num = Number(amount) || 0;
  if (num === 0) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatRupiahCompact(amount) {
  const num = Number(amount) || 0;
  if (num >= 1_000_000_000) {
    return `Rp ${(num / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  }
  if (num >= 1_000_000) {
    return `Rp ${(num / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  return formatRupiah(num);
}

export function formatTanggal(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function diffDays(endDateStr, refDateStr) {
  if (!endDateStr) return null;
  const parseLocalMidnight = (str) => {
    const parts = String(str).trim().split('-');
    if (parts.length === 3) {
      const [y, m, d] = parts.map(Number);
      if (y && m && d) return new Date(y, m - 1, d, 0, 0, 0, 0);
    }
    const dt = new Date(str);
    if (Number.isNaN(dt.getTime())) return null;
    dt.setHours(0, 0, 0, 0);
    return dt;
  };

  const end = parseLocalMidnight(endDateStr);
  let ref;
  if (refDateStr) {
    ref = parseLocalMidnight(refDateStr);
  } else {
    ref = new Date();
    ref.setHours(0, 0, 0, 0);
  }
  if (!end || !ref) return null;
  return Math.round((end.getTime() - ref.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Menentukan kode warna & status masa berlaku SPK berdasarkan tanggal acuan:
 * - EXPIRED (Abu-abu): Sudah melewati tanggal berakhir (sisa < 0) -> Selesai
 * - CRITICAL_H7 (Merah Menyala): Aktif, sisa 0 s/d 7 hari (Kritis 7 hari selesai)
 * - WARNING_H30 (Kuning/Amber): Aktif, sisa 8 s/d 14 hari (Waspada 14 hari)
 * - ACTIVE (Hijau): Aktif, sisa > 14 hari (Aktif Aman > 30 hari)
 * - PROSES / NOTA_DINAS / BELUM_LENGKAP (Biru/Slate): Belum ada tanggal berakhir
 */
export function getContractStatus(item, refDateStr) {
  const sisaHari = diffDays(item.berakhir, refDateStr);

  if (sisaHari === null) {
    const prog = (item.progresLakdan || '').toUpperCase();
    if (prog.includes('PROSES')) {
      return {
        code: 'PROSES',
        label: 'Proses SPK',
        shortLabel: 'Proses SPK',
        sisaHari: null,
        priority: 4,
      };
    }
    if (prog.includes('NOTA')) {
      return {
        code: 'NOTA_DINAS',
        label: 'Nota Dinas',
        shortLabel: 'Nota Dinas',
        sisaHari: null,
        priority: 5,
      };
    }
    return {
      code: 'BELUM_LENGKAP',
      label: 'Tanggal Kosong',
      shortLabel: 'Belum Lengkap',
      sisaHari: null,
      priority: 6,
    };
  }

  if (sisaHari < 0) {
    return {
      code: 'EXPIRED',
      label: `Selesai (Lewat ${Math.abs(sisaHari)} hr)`,
      shortLabel: 'Selesai',
      sisaHari,
      priority: 3,
    };
  }

  if (sisaHari <= 7) {
    const label = sisaHari === 0 ? 'OFF HARI INI!' : `KRITIS H-${sisaHari} (7 Hari Selesai)`;
    const shortLabel = sisaHari === 0 ? 'OFF HARI INI' : `H-${sisaHari} Kritis`;
    return {
      code: '<= 7',
      label,
      shortLabel,
      sisaHari,
      priority: 1,
    };
  }

  if (sisaHari <= 14) {
    return {
      code: '8–14',
      label: `Waspada H-${sisaHari} (14 Hari)`,
      shortLabel: `H-${sisaHari} Waspada`,
      sisaHari,
      priority: 2,
    };
  }

  return {
    code: 'ACTIVE',
    label: `Aktif Aman (${sisaHari} hr)`,
    shortLabel: 'Aktif Aman',
    sisaHari,
    priority: 2.5,
  };
}

export function getKategoriPekerjaan(item) {
  const u = (item.uraian || item.perihal || '').toUpperCase();
  const kode = (item.kodeAnggaran || item.posAnggaran || '').toUpperCase();

  if (u.includes('CRANE') || u.includes('KENDARAAN') || u.includes('KENDARAN')) {
    return 'Sewa Crane & Kendaraan';
  }
  if (u.includes('PEMELIHARAAN ROW') || u.includes('ROW YANTEK') || u.includes('PEKERJAAN ROW')) {
    return 'Pemeliharaan ROW';
  }
  if (u.includes('PEMELIHARAAN KONSTRUKSI') || u.includes('PEMELIHARAAN KONTRUKSI')) {
    return 'Pemeliharaan Konstruksi';
  }
  if (u.includes('PERINTISAN')) {
    return 'Perintisan Yantek';
  }
  if (kode.includes('2001') || u.includes('ALAT') || u.includes('ALKER') || u.includes('SMARTPHONE') || u.includes('LAPTOP') || u.includes('LAMPU') || u.includes('HAND TOOLS') || u.includes('AKUSTIK')) {
    return 'Pengadaan Alat Kerja';
  }
  if (u.includes('MANAGE SERVICE') || u.includes('FASOP')) {
    return 'Project Manage Service';
  }
  if (u === 'MCU') return 'MCU';
  if (u.includes('RENOV')) return 'Renovasi Kantor';
  if (u === 'NIAGA') return 'Niaga';
  return 'Lainnya';
}

export function getDataIssues(item) {
  const issues = [];
  if (!item.nilaiSpk || Number(item.nilaiSpk) <= 0) issues.push('Nilai SPK kosong');
  if (!item.vendor || !item.vendor.trim()) issues.push('Vendor kosong');
  if (!item.mulai) issues.push('Tanggal mulai kosong');
  if (!item.berakhir) issues.push('Tanggal berakhir kosong');
  if (item.catatan && item.catatan.toLowerCase().includes('skko')) issues.push(item.catatan);
  return issues;
}

export function normalizeVendorName(name) {
  if (!name) return '';
  return name.replace(/^PT\.?\s*/i, 'PT ').replace(/\s+/g, ' ').trim().toUpperCase();
}
