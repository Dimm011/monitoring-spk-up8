import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileUp,
  FileWarning,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Plus,
  RefreshCw,
  Settings,
  ShieldAlert,
  Table2,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from './context/AuthContext';
import LoginPage from './components/LoginPage';
import { SPK_PERALIHAN_INITIAL, SPK_UP8_INITIAL, SUMMARY_REKAP } from './data/spkData';
import { isSupabaseConfigured, supabase } from './lib/supabaseClient';
import {
  formatRupiah,
  formatRupiahCompact,
  formatTanggal,
  getContractStatus,
  getDataIssues,
  getKategoriPekerjaan,
  normalizeVendorName,
} from './utils/statusHelper';
import {
  exportSingleSpkCsv,
  exportSingleSpkExcel,
  exportToExcel,
  exportToPDF,
  importFromExcel,
} from './utils/exportHelper';

const formatRupiahFull = (nilai) => {
  const angka = Math.round(Number(nilai) || 0);
  return `Rp. ${angka.toLocaleString('id-ID')},-`;
};

const DEFAULT_BUDGET = {
  paguAO: 25_000_000_000, // Rp 25 M
  paguAI: 10_000_000_000, // Rp 10 M
};

const KODE_ANGGARAN_LIST = [
  { kode: '1000', nama: '1000 - BTKL', defaultPagu: 1_000_000_000 },
  { kode: '2001', nama: '2001 - ALKER (Alat Kerja)', defaultPagu: 5_000_000_000 },
  { kode: '2002', nama: '2002 - MATERIAL', defaultPagu: 1_000_000_000 },
  { kode: '3000', nama: '3000 - KENDARAAN (BBM & Sewa)', defaultPagu: 6_000_000_000 },
  { kode: '4000', nama: '4000 - PEMELIHARAAN', defaultPagu: 1_000_000_000 },
  { kode: '6001', nama: '6001 - HONORARIUM', defaultPagu: 500_000_000 },
  { kode: '6002', nama: '6002 - PERJALANAN DINAS', defaultPagu: 500_000_000 },
  { kode: '6003', nama: '6003 - PEMELIHARAAN DAN PENUNJANG', defaultPagu: 500_000_000 },
  { kode: '6004', nama: '6004 - BAHAN MAKANAN KONSUMSI', defaultPagu: 500_000_000 },
  { kode: '6005', nama: '6005 - ASURANSI', defaultPagu: 500_000_000 },
  { kode: '7000', nama: '7000 - SUBKON (Subkontraktor)', defaultPagu: 12_000_000_000 },
  { kode: '8000', nama: '8000 - DENDA', defaultPagu: 500_000_000 },
  { kode: '9000', nama: '9000 - BPP AFILIASI LAINNYA', defaultPagu: 500_000_000 },
  { kode: '9009', nama: '9009 - BIAYA PENGELOLAAN TENAGA KERJA', defaultPagu: 500_000_000 },
];

const DEFAULT_PRK_BUDGETS = KODE_ANGGARAN_LIST.reduce((acc, item) => {
  acc[item.kode] = item.defaultPagu;
  return acc;
}, {});

function getSafeFileUrl(item) {
  if (!item) return '';
  if (typeof item.file === 'string') return item.file.trim();
  if (item.file && typeof item.file === 'object' && typeof item.file.url === 'string') {
    return item.file.url.trim();
  }
  if (typeof item.file_url === 'string') return item.file_url.trim();
  return '';
}

function getSafeFileName(item) {
  if (!item) return 'SPK.pdf';
  if (typeof item.file_name === 'string' && item.file_name.trim()) return item.file_name.trim();
  if (item.file && typeof item.file === 'object' && typeof item.file.name === 'string') {
    return item.file.name.trim();
  }
  const spkNo = typeof item.nomorSpk === 'string' && item.nomorSpk.trim() ? item.nomorSpk.trim() : 'SPK';
  return `${spkNo}.pdf`;
}

function extractStoragePathFromUrl(url, bucket = 'spk-files') {
  if (!url || typeof url !== 'string') return '';
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = url.indexOf(marker);
  if (idx !== -1) {
    const rawPath = url.slice(idx + marker.length).split('?')[0];
    try {
      return decodeURIComponent(rawPath);
    } catch {
      return rawPath;
    }
  }
  const bucketMarker = `/${bucket}/`;
  const bIdx = url.indexOf(bucketMarker);
  if (bIdx !== -1) {
    const rawPath = url.slice(bIdx + bucketMarker.length).split('?')[0];
    try {
      return decodeURIComponent(rawPath);
    } catch {
      return rawPath;
    }
  }
  return '';
}

function dbToSpk(row) {
  const safeFile = getSafeFileUrl(row);
  return {
    id: row.id,
    no: Number(row.no) || 1,
    ul: row.ul || '',
    kodeAnggaran: row.kode_anggaran || '',
    jenisAnggaran: row.jenis_anggaran || 'AO',
    uraian: row.uraian || '',
    vendor: row.vendor || '',
    nomorSpk: row.nomor_spk || '',
    noAmandemen: row.no_amandemen || '',
    perihalAmandemen: row.perihal_amandemen || '',
    dpp: Number(row.dpp) || 0,
    ppn: Number(row.ppn) || 0,
    nilaiSpk: Number(row.nilai_spk) || 0,
    mulai: row.mulai || '',
    berakhir: row.berakhir || '',
    progresLakdan: row.progres_lakdan || 'SELESAI SPK',
    keterangan: row.keterangan || '',
    catatan: row.catatan || '',
    file: safeFile,
    file_url: typeof row.file_url === 'string' ? row.file_url : safeFile,
    file_name: typeof row.file_name === 'string' ? row.file_name : '',
  };
}

function spkToDb(item, includeExtendedFileCols = false) {
  const safeFile = getSafeFileUrl(item);
  const row = {
    id: item.id,
    no: Number(item.no) || 1,
    ul: item.ul || '',
    kode_anggaran: item.kodeAnggaran || '',
    jenis_anggaran: item.jenisAnggaran || 'AO',
    uraian: item.uraian || '',
    vendor: item.vendor || '',
    nomor_spk: item.nomorSpk || '',
    no_amandemen: item.noAmandemen || '',
    perihal_amandemen: item.perihalAmandemen || '',
    dpp: Number(item.dpp) || 0,
    ppn: Number(item.ppn) || 0,
    nilai_spk: Number(item.nilaiSpk) || 0,
    mulai: item.mulai || null,
    berakhir: item.berakhir || null,
    progres_lakdan: item.progresLakdan || 'SELESAI SPK',
    keterangan: item.keterangan || '',
    catatan: item.catatan || '',
    file: safeFile || '',
    updated_at: new Date().toISOString(),
  };
  if (includeExtendedFileCols) {
    row.file_url =
      typeof item.file_url === 'string' && item.file_url.trim()
        ? item.file_url.trim()
        : safeFile || null;
    row.file_name =
      typeof item.file_name === 'string' && item.file_name.trim()
        ? item.file_name.trim()
        : null;
  }
  return row;
}

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function StatusBadge({ status }) {
  const map = {
    ACTIVE: 'badge-active',
    WARNING_H30: 'badge-warning',
    CRITICAL_H7: 'badge-critical',
    EXPIRED: 'badge-expired',
    PROSES: 'badge-proses',
    NOTA_DINAS: 'badge-nota',
    BELUM_LENGKAP: 'badge-expired',
  };
  return (
    <span className={`badge ${map[status.code] || 'badge-expired'}`}>
      {status.code === 'CRITICAL_H7' && <BellRing size={12} />}
      {status.code === 'WARNING_H30' && <AlertTriangle size={12} />}
      {status.code === 'ACTIVE' && <CheckCircle2 size={12} />}
      {status.label}
    </span>
  );
}

function getRowClass(code) {
  if (code === 'CRITICAL_H7') return 'row-critical';
  if (code === 'WARNING_H30') return 'row-warning';
  if (code === 'ACTIVE') return 'row-active';
  if (code === 'EXPIRED') return 'row-expired';
  return '';
}

function computeRekapSummary(items, getGroup) {
  const map = new Map();
  let totalNilai = 0;
  let totalJumlah = 0;

  items.forEach((item) => {
    const { key, label, isEmpty } = getGroup(item);
    const val = Number(item.nilaiSpk) || 0;
    const prev = map.get(key) || { key, label, isEmpty, jumlah: 0, nilai: 0 };
    prev.jumlah += 1;
    prev.nilai += val;
    map.set(key, prev);
    totalJumlah += 1;
    totalNilai += val;
  });

  const rows = Array.from(map.values())
    .sort((a, b) => b.nilai - a.nilai)
    .map((row) => ({
      ...row,
      pct: totalNilai > 0 ? (row.nilai / totalNilai) * 100 : 0,
    }));

  const uniqueCount = rows.filter((r) => !r.isEmpty).length;
  return { rows, totalJumlah, totalNilai, uniqueCount };
}

function DashboardRekapCard({ title, badgeText, badgeClass, entityHeader, barClass, summary }) {
  return (
    <div className="rekap-card">
      <div className="card-header">
        <h3 className="card-title">{title}</h3>
        <span className={badgeClass}>{badgeText}</span>
      </div>
      <div className="table-wrap">
        <table className="rekap-table">
          <thead>
            <tr>
              <th style={{ width: 42 }}>No</th>
              <th>{entityHeader}</th>
              <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Jumlah SPK</th>
              <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Nilai SPK (Rp)</th>
              <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>% Nilai</th>
            </tr>
          </thead>
          <tbody>
            {summary.rows.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', color: '#64748b', padding: 20 }}>
                  Belum ada data SPK.
                </td>
              </tr>
            ) : (
              <>
                {summary.rows.map((row, idx) => (
                  <tr key={row.key}>
                    <td>{idx + 1}</td>
                    <td style={{ fontWeight: 600, color: row.isEmpty ? '#64748b' : '#0f172a' }}>
                      {row.label}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{row.jumlah}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{formatRupiah(row.nilai)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="rekap-pct-cell">
                        <span className="rekap-pct-text">{row.pct.toFixed(1)}%</span>
                        <div className="rekap-bar-track">
                          <div className={barClass} style={{ width: `${Math.min(100, row.pct)}%` }} />
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
                <tr className="rekap-total-row">
                  <td></td>
                  <td>TOTAL</td>
                  <td style={{ textAlign: 'right' }}>{summary.totalJumlah}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {formatRupiah(summary.totalNilai)}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {summary.totalNilai > 0 ? '100%' : '0%'}
                  </td>
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SpkActionButtons({
  item,
  refDate,
  canUpload,
  canDownload,
  canDeletePdf,
  onUploadPdf,
  onPreviewSpk,
  onDownloadPdf,
  onDeletePdf,
}) {
  const [openMenu, setOpenMenu] = useState(false);
  const inputRef = useRef(null);
  const hasPdf = Boolean(getSafeFileUrl(item));

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
      {canUpload && (
        <>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,application/pdf"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadPdf(item.id, item.nomorSpk, f);
              e.target.value = '';
            }}
          />
          <button
            className="btn btn-sm btn-outline"
            onClick={() => inputRef.current?.click()}
            title={hasPdf ? `Ganti PDF (${getSafeFileName(item)})` : 'Upload Soft File SPK (PDF)'}
          >
            <FileUp size={13} color={hasPdf ? '#059669' : '#0284c7'} />
            {hasPdf ? 'Ganti PDF' : 'Upload PDF'}
          </button>
        </>
      )}

      {canDownload && (
        <div className="dl-menu-wrap">
          <button
            className="btn btn-sm btn-outline"
            onClick={() => setOpenMenu((v) => !v)}
            title="Pilih format download"
          >
            <Download size={13} /> Download <ChevronDown size={12} />
          </button>
          {openMenu && (
            <div className="dl-menu" onMouseLeave={() => setOpenMenu(false)}>
              <button
                disabled={!hasPdf}
                onClick={() => {
                  setOpenMenu(false);
                  onDownloadPdf(item);
                }}
              >
                <FileText size={13} /> {hasPdf ? 'Soft File PDF' : 'PDF (Belum Upload)'}
              </button>
              <button
                onClick={() => {
                  setOpenMenu(false);
                  exportSingleSpkCsv(item, refDate);
                }}
              >
                <Table2 size={13} /> Download CSV
              </button>
              <button
                onClick={() => {
                  setOpenMenu(false);
                  exportSingleSpkExcel(item, refDate);
                }}
              >
                <FileSpreadsheet size={13} /> Download Excel
              </button>
            </div>
          )}
        </div>
      )}

      <button
        className="btn btn-sm btn-primary"
        onClick={() => onPreviewSpk(item)}
        title="Lihat rincian lengkap SPK & dokumen"
      >
        <Eye size={13} /> Preview
      </button>

      {hasPdf && canDeletePdf && onDeletePdf && (
        <button
          className="btn btn-sm btn-outline"
          onClick={() => onDeletePdf(item.id, item.nomorSpk)}
          title="Hapus Soft File PDF"
        >
          <Trash2 size={13} color="#dc2626" />
        </button>
      )}
    </div>
  );
}

export default function App() {
  const { user, currentRole, permissions, loadingAuth, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [refDate, setRefDate] = useState(getTodayStr);
  const [spkList, setSpkList] = useState([]);

  const [budgetConfig, setBudgetConfig] = useState(DEFAULT_BUDGET);
  const [isPaguLocked, setIsPaguLocked] = useState(() => {
    try {
      return localStorage.getItem('pagu_locked') !== 'false';
    } catch {
      return true;
    }
  });
  const [prkBudgets, setPrkBudgets] = useState(DEFAULT_PRK_BUDGETS);

  const [pdfPreview, setPdfPreview] = useState(null); // { title, fileName, url, item }
  const [previewSpk, setPreviewSpk] = useState(null);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [prkModalOpen, setPrkModalOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [prkFilter, setPrkFilter] = useState('ALL');
  const [jenisFilter, setJenisFilter] = useState('ALL');
  const [modalItem, setModalItem] = useState(null);
  const [toast, setToast] = useState('');
  const [dbStatus, setDbStatus] = useState(isSupabaseConfigured ? 'connecting' : 'error');
  const fileInputRef = useRef(null);

  // Fetch & Subscribe Real-time Supabase (100% tanpa localStorage)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setDbStatus('error');
      return undefined;
    }

    let active = true;

    async function loadInitialFromSupabase() {
      try {
        const [{ data: spkRows, error: spkErr }, { data: angRows, error: angErr }] = await Promise.all([
          supabase.from('spk').select('*').order('no', { ascending: true }),
          supabase.from('anggaran').select('*'),
        ]);
        if (!active) return;

        if (spkErr) {
          showToast(`Gagal memuat data SPK dari Supabase: ${spkErr.message}`);
          setDbStatus('error');
        } else if (Array.isArray(spkRows)) {
          if (spkRows.length === 0) {
            const seedRows = SPK_UP8_INITIAL.map(spkToDb);
            const { error: seedErr } = await supabase.from('spk').upsert(seedRows, { onConflict: 'id' });
            if (seedErr) {
              showToast(`Gagal seed data awal SPK: ${seedErr.message}`);
            } else if (active) {
              setSpkList(SPK_UP8_INITIAL);
            }
          } else {
            setSpkList(spkRows.map(dbToSpk));
          }
        }

        if (angErr) {
          showToast(`Gagal memuat data anggaran dari Supabase: ${angErr.message}`);
        } else if (Array.isArray(angRows) && angRows.length > 0) {
          const nextPrk = { ...DEFAULT_PRK_BUDGETS };
          let nextAO = null;
          let nextAI = null;
          angRows.forEach((r) => {
            if (r.kode === 'PAGU_AO') {
              nextAO = Number(r.pagu_awal) || 0;
            } else if (r.kode === 'PAGU_AI') {
              nextAI = Number(r.pagu_awal) || 0;
            } else {
              nextPrk[r.kode] = Number(r.pagu_awal) || 0;
            }
          });
          setPrkBudgets(nextPrk);
          if (nextAO !== null || nextAI !== null) {
            setBudgetConfig((prev) => ({
              paguAO: nextAO !== null ? nextAO : prev.paguAO,
              paguAI: nextAI !== null ? nextAI : prev.paguAI,
            }));
          }
        }

        if (!spkErr) setDbStatus('connected');
      } catch (err) {
        if (active) {
          setDbStatus('error');
          showToast(`Koneksi Supabase bermasalah: ${err.message}`);
        }
      }
    }

    loadInitialFromSupabase();

    const channel = supabase
      .channel('realtime-monitoring')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'spk' }, (payload) => {
        if (payload.eventType === 'INSERT') {
          const item = dbToSpk(payload.new);
          setSpkList((prev) => (prev.some((x) => x.id === item.id) ? prev : [item, ...prev]));
        } else if (payload.eventType === 'UPDATE') {
          const item = dbToSpk(payload.new);
          setSpkList((prev) => prev.map((x) => (x.id === item.id ? item : x)));
        } else if (payload.eventType === 'DELETE') {
          setSpkList((prev) => prev.filter((x) => x.id !== payload.old.id));
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'anggaran' }, (payload) => {
        if (payload.new && payload.new.kode) {
          if (payload.new.kode === 'PAGU_AO') {
            setBudgetConfig((prev) => ({ ...prev, paguAO: Number(payload.new.pagu_awal) || 0 }));
            setIsPaguLocked(true);
            try { localStorage.setItem('pagu_locked', 'true'); } catch {}
          } else if (payload.new.kode === 'PAGU_AI') {
            setBudgetConfig((prev) => ({ ...prev, paguAI: Number(payload.new.pagu_awal) || 0 }));
            setIsPaguLocked(true);
            try { localStorage.setItem('pagu_locked', 'true'); } catch {}
          } else {
            setPrkBudgets((prev) => ({ ...prev, [payload.new.kode]: Number(payload.new.pagu_awal) || 0 }));
          }
        }
      })
      .subscribe((status) => {
        if (active && status === 'SUBSCRIBED') setDbStatus('connected');
      });

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const saveBudgetConfig = async (nextBudget) => {
    setBudgetConfig(nextBudget);
    setIsPaguLocked(true);
    try {
      localStorage.setItem('pagu_locked', 'true');
    } catch {}
    if (isSupabaseConfigured && supabase) {
      const now = new Date().toISOString();
      const rows = [
        {
          kode: 'PAGU_AO',
          nama: 'Pagu Anggaran Operasi (AO)',
          jenis: 'AO',
          pagu_awal: Number(nextBudget.paguAO) || 0,
          updated_at: now,
        },
        {
          kode: 'PAGU_AI',
          nama: 'Pagu Anggaran Investasi (AI)',
          jenis: 'AI',
          pagu_awal: Number(nextBudget.paguAI) || 0,
          updated_at: now,
        },
      ];
      const { error } = await supabase.from('anggaran').upsert(rows, { onConflict: 'kode' });
      if (error) {
        showToast(`Gagal menyimpan pagu AO/AI ke Supabase: ${error.message}`);
        return;
      }
    }
    setBudgetModalOpen(false);
    showToast('Pagu Anggaran AO & AI berhasil disimpan dan dikunci.');
  };

  const savePrkBudgets = async (nextPrk) => {
    setPrkBudgets(nextPrk);
    if (isSupabaseConfigured && supabase) {
      const rows = KODE_ANGGARAN_LIST.map((k) => ({
        kode: k.kode,
        nama: k.nama.replace(`${k.kode} - `, ''),
        jenis: 'AO',
        pagu_awal: Number(nextPrk[k.kode]) || 0,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase.from('anggaran').upsert(rows, { onConflict: 'kode' });
      if (error) {
        showToast(`Gagal menyimpan pagu ke Supabase: ${error.message}`);
        return;
      }
    }
    setPrkModalOpen(false);
    showToast('Pagu per Kode Anggaran berhasil disimpan ke Supabase.');
  };

  // Enrich setiap SPK UP8 dengan status warna, rincian DPP/PPN, & isu data
  const enrichedUp8 = useMemo(() => {
    return spkList.map((item) => {
      const nilai = Number(item.nilaiSpk) || 0;
      const dppVal = item.dpp !== undefined && item.dpp !== '' ? Number(item.dpp) : Math.round(nilai / 1.11);
      const ppnVal = item.ppn !== undefined && item.ppn !== '' ? Number(item.ppn) : nilai - dppVal;
      return {
        ...item,
        dppVal,
        ppnVal,
        status: getContractStatus(item, refDate),
        kategori: getKategoriPekerjaan(item),
        issues: getDataIssues(item),
      };
    });
  }, [spkList, refDate]);

  const enrichedPeralihan = useMemo(() => {
    return SPK_PERALIHAN_INITIAL.map((item) => ({
      ...item,
      status: getContractStatus(item, refDate),
    }));
  }, [refDate]);

  // Statistik KPI utama + Penyerapan AO & AI
  const stats = useMemo(() => {
    const counts = {
      total: enrichedUp8.length,
      ACTIVE: 0,
      WARNING_H30: 0,
      CRITICAL_H7: 0,
      EXPIRED: 0,
      PROSES: 0,
      NOTA_DINAS: 0,
      BELUM_LENGKAP: 0,
    };
    let totalNilai = 0;
    let realisasiAO = 0;
    let realisasiAI = 0;
    let countAO = 0;
    let countAI = 0;
    let bermasalah = 0;
    const kategoriMap = new Map();

    enrichedUp8.forEach((item) => {
      counts[item.status.code] = (counts[item.status.code] || 0) + 1;
      const val = Number(item.nilaiSpk) || 0;
      totalNilai += val;

      const jns = (item.jenisAnggaran || 'AO').toUpperCase();
      if (jns === 'AI') {
        realisasiAI += val;
        countAI += 1;
      } else {
        realisasiAO += val;
        countAO += 1;
      }

      if (item.issues.length > 0) bermasalah += 1;
      kategoriMap.set(item.kategori, (kategoriMap.get(item.kategori) || 0) + 1);
    });

    const paguAO = Number(budgetConfig.paguAO) || 0;
    const paguAI = Number(budgetConfig.paguAI) || 0;
    const totalPagu = paguAO + paguAI;
    const pctAO = paguAO > 0 ? (realisasiAO / paguAO) * 100 : 0;
    const pctAI = paguAI > 0 ? (realisasiAI / paguAI) * 100 : 0;
    const pctTotal = totalPagu > 0 ? (totalNilai / totalPagu) * 100 : 0;

    const kategoriArr = Array.from(kategoriMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    // Hitung Realisasi, Jumlah SPK, & Sisa Pagu per Kode Anggaran
    const prkTotals = {};
    const prkCounts = {};
    enrichedUp8.forEach((item) => {
      const k = (item.kodeAnggaran || '').split(' ')[0].trim();
      if (k) {
        prkTotals[k] = (prkTotals[k] || 0) + (Number(item.nilaiSpk) || 0);
        prkCounts[k] = (prkCounts[k] || 0) + 1;
      }
    });

    const prkAbsorption = KODE_ANGGARAN_LIST.map((ref) => {
      const pagu = Number(prkBudgets[ref.kode]) || 0;
      const terserap = prkTotals[ref.kode] || 0;
      const jumlahSpk = prkCounts[ref.kode] || 0;
      const sisa = pagu - terserap;
      const pct = pagu > 0 ? (terserap / pagu) * 100 : 0;
      return {
        kode: ref.kode,
        nama: ref.nama.replace(`${ref.kode} - `, ''),
        jumlahSpk,
        pagu,
        terserap,
        sisa,
        pct,
      };
    });

    const totalPrkPagu = prkAbsorption.reduce((s, x) => s + x.pagu, 0);
    const totalPrkTerserap = prkAbsorption.reduce((s, x) => s + x.terserap, 0);
    const totalPrkSisa = totalPrkPagu - totalPrkTerserap;
    const totalPrkPct = totalPrkPagu > 0 ? (totalPrkTerserap / totalPrkPagu) * 100 : 0;

    return {
      counts,
      totalNilai,
      realisasiAO,
      realisasiAI,
      countAO,
      countAI,
      paguAO,
      paguAI,
      totalPagu,
      pctAO,
      pctAI,
      pctTotal,
      bermasalah,
      kategoriArr,
      prkAbsorption,
      totalPrkPagu,
      totalPrkTerserap,
      totalPrkSisa,
      totalPrkPct,
    };
  }, [enrichedUp8, budgetConfig, prkBudgets]);

  // List alert aktif (H-7, H-30, Aktif)
  const activeAlerts = useMemo(() => {
    return enrichedUp8
      .filter((x) => ['CRITICAL_H7', 'WARNING_H30', 'ACTIVE'].includes(x.status.code))
      .sort((a, b) => (a.status.sisaHari ?? 9999) - (b.status.sisaHari ?? 9999));
  }, [enrichedUp8]);

  const criticalH7List = useMemo(
    () => activeAlerts.filter((x) => x.status.code === 'CRITICAL_H7'),
    [activeAlerts]
  );

  const warningH30List = useMemo(
    () => activeAlerts.filter((x) => x.status.code === 'WARNING_H30'),
    [activeAlerts]
  );

  // Filtered SPK UP8 table
  const filteredUp8 = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedUp8
      .filter((item) => {
        if (statusFilter !== 'ALL' && item.status.code !== statusFilter) return false;
        if (prkFilter !== 'ALL' && !(item.kodeAnggaran || '').startsWith(prkFilter)) return false;
        if (jenisFilter !== 'ALL' && (item.jenisAnggaran || 'AO').toUpperCase() !== jenisFilter) return false;
        if (q) {
          const hay = `${item.nomorSpk} ${item.ul || ''} ${item.uraian} ${item.vendor} ${item.kodeAnggaran} ${item.keterangan}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmpNomor = (a.nomorSpk || '').localeCompare(b.nomorSpk || '', undefined, {
          numeric: true,
          sensitivity: 'base',
        });
        return cmpNomor !== 0 ? cmpNomor : (Number(a.no) || 0) - (Number(b.no) || 0);
      });
  }, [enrichedUp8, statusFilter, prkFilter, jenisFilter, searchQuery]);

  // Rekap Vendor
  const vendorRekap = useMemo(() => {
    const map = new Map();
    enrichedUp8.forEach((item) => {
      const v = normalizeVendorName(item.vendor) || 'BELUM ADA VENDOR';
      const prev = map.get(v) || { vendor: v, jumlah: 0, nilai: 0, aktif: 0, kritis: 0 };
      prev.jumlah += 1;
      prev.nilai += Number(item.nilaiSpk) || 0;
      if (['ACTIVE', 'WARNING_H30', 'CRITICAL_H7'].includes(item.status.code)) prev.aktif += 1;
      if (item.status.code === 'CRITICAL_H7') prev.kritis += 1;
      map.set(v, prev);
    });
    return Array.from(map.values()).sort((a, b) => b.nilai - a.nilai);
  }, [enrichedUp8]);

  // Rekapitulasi Dashboard: per Unit Layanan (UL) & per Mitra Kerja / Subkon
  const ulRekap = useMemo(
    () =>
      computeRekapSummary(enrichedUp8, (item) => {
        const raw = (item.ul || '').trim();
        return raw
          ? { key: raw.toUpperCase(), label: raw, isEmpty: false }
          : { key: '__EMPTY_UL__', label: 'Belum Ada UL', isEmpty: true };
      }),
    [enrichedUp8]
  );

  const mitraRekap = useMemo(
    () =>
      computeRekapSummary(enrichedUp8, (item) => {
        const normalized = normalizeVendorName(item.vendor);
        return normalized
          ? { key: normalized, label: normalized, isEmpty: false }
          : { key: '__EMPTY_MITRA__', label: 'BELUM ADA MITRA', isEmpty: true };
      }),
    [enrichedUp8]
  );

  const handleUploadSpkPdf = async (spkId, nomorSpk, file) => {
    if (!isSupabaseConfigured || !supabase) {
      showToast('Supabase belum dikonfigurasi di .env.local.');
      return;
    }
    try {
      const safeName = `${spkId}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const { error: uploadErr } = await supabase.storage
        .from('spk-files')
        .upload(safeName, file, { upsert: true, contentType: file.type || 'application/pdf' });
      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase.storage.from('spk-files').getPublicUrl(safeName);
      const publicUrl = typeof urlData?.publicUrl === 'string' ? urlData.publicUrl : '';
      if (!publicUrl) throw new Error('Gagal mendapatkan publicUrl dari Supabase Storage.');

      const { error: updateErr } = await supabase
        .from('spk')
        .update({ file: publicUrl, file_url: publicUrl, file_name: file.name, updated_at: new Date().toISOString() })
        .eq('id', spkId);

      if (updateErr) {
        // Fallback jika kolom file_url / file_name belum ada di tabel spk
        const { error: fallbackErr } = await supabase
          .from('spk')
          .update({ file: publicUrl, updated_at: new Date().toISOString() })
          .eq('id', spkId);
        if (fallbackErr) throw fallbackErr;
      }

      setSpkList((prev) =>
        prev.map((x) => (x.id === spkId ? { ...x, file: publicUrl, file_url: publicUrl, file_name: file.name } : x))
      );
      showToast(`Soft file PDF untuk ${nomorSpk} berhasil diunggah ke Supabase.`);
    } catch (err) {
      showToast(`Gagal mengunggah PDF: ${err?.message || 'Terjadi kesalahan'}`);
    }
  };

  const handleViewPdf = (item) => {
    try {
      const fileUrl = getSafeFileUrl(item);
      if (!fileUrl) {
        showToast('Soft file PDF belum tersedia.');
        return;
      }
      setPdfPreview({
        title: typeof item.nomorSpk === 'string' ? item.nomorSpk : 'SPK',
        fileName: getSafeFileName(item),
        url: fileUrl,
        item,
      });
    } catch (err) {
      showToast(`Gagal membuka pratinjau PDF: ${err?.message || 'Terjadi kesalahan'}`);
    }
  };

  const handleDownloadPdf = (item) => {
    try {
      const fileUrl = getSafeFileUrl(item);
      if (!fileUrl) {
        showToast('Soft file PDF belum diunggah untuk SPK ini.');
        return;
      }
      const spkNo = typeof item.nomorSpk === 'string' && item.nomorSpk ? item.nomorSpk : 'SPK';
      const a = document.createElement('a');
      a.href = fileUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.download = `${spkNo.replace(/[/\\?%*:|"<>]/g, '_')}.pdf`;
      a.click();
    } catch (err) {
      showToast(`Gagal mengunduh PDF: ${err?.message || 'Terjadi kesalahan'}`);
    }
  };

  const handleDeletePdf = async (spkId, nomorSpk) => {
    if (!window.confirm(`Hapus soft file PDF untuk SPK ${nomorSpk}?`)) return;
    const targetItem = spkList.find((x) => x.id === spkId);

    if (isSupabaseConfigured && supabase) {
      const fileUrl = getSafeFileUrl(targetItem);
      const storagePaths = [];
      const extractedPath = extractStoragePathFromUrl(fileUrl, 'spk-files');
      if (extractedPath) {
        storagePaths.push(extractedPath);
      } else if (targetItem?.file_name) {
        storagePaths.push(`${spkId}_${targetItem.file_name.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
      }

      if (storagePaths.length > 0) {
        const { error: storageErr } = await supabase.storage.from('spk-files').remove(storagePaths);
        if (storageErr) {
          showToast(`Gagal menghapus file PDF di Storage: ${storageErr.message}`);
          return;
        }
      }

      const { error: updateErr } = await supabase
        .from('spk')
        .update({ file: null, file_url: null, file_name: null, updated_at: new Date().toISOString() })
        .eq('id', spkId);

      if (updateErr) {
        const { error: fallbackErr } = await supabase
          .from('spk')
          .update({ file: null, updated_at: new Date().toISOString() })
          .eq('id', spkId);
        if (fallbackErr) {
          showToast(`Gagal menghapus link PDF: ${fallbackErr.message}`);
          return;
        }
      }
    }

    setSpkList((prev) =>
      prev.map((x) => (x.id === spkId ? { ...x, file: '', file_url: '', file_name: '' } : x))
    );
    showToast(`Soft file PDF ${nomorSpk} dihapus.`);
  };

  const handleSaveModal = async (form, pendingPdfFile) => {
    let targetId = form.id;
    let savedItem = null;
    if (form.id) {
      const next = spkList.map((item) => (item.id === form.id ? { ...item, ...form } : item));
      savedItem = next.find((x) => x.id === form.id);
      setSpkList(next);
    } else {
      const nextNo = spkList.reduce((m, x) => Math.max(m, Number(x.no) || 0), 0) + 1;
      targetId = `UP8-${Date.now()}`;
      savedItem = { ...form, id: targetId, no: nextNo, file: '' };
      setSpkList((prev) => [savedItem, ...prev]);
    }
    if (isSupabaseConfigured && supabase && savedItem) {
      const { error } = await supabase.from('spk').upsert(spkToDb(savedItem), { onConflict: 'id' });
      if (error) {
        showToast(`Gagal menyimpan SPK ke Supabase: ${error.message}`);
        return;
      }
    }
    if (pendingPdfFile) {
      await handleUploadSpkPdf(targetId, form.nomorSpk, pendingPdfFile);
    }
    showToast(form.id ? `SPK ${form.nomorSpk} diperbarui.` : `SPK baru ${form.nomorSpk} ditambahkan.`);
    setModalItem(null);
  };

  const handleDelete = async (id, nomor) => {
    if (!window.confirm(`Hapus data SPK ${nomor}?`)) return;
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('spk').delete().eq('id', id);
      if (error) {
        showToast(`Gagal menghapus SPK di Supabase: ${error.message}`);
        return;
      }
    }
    setSpkList((prev) => prev.filter((x) => x.id !== id));
    showToast(`SPK ${nomor} dihapus.`);
  };

  const handleImportExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imported = await importFromExcel(file);
      if (imported.length === 0) {
        showToast('Tidak ditemukan baris SPK valid di file tersebut.');
        return;
      }
      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase.from('spk').upsert(imported.map(spkToDb), { onConflict: 'id' });
        if (error) {
          showToast(`Gagal import ke Supabase: ${error.message}`);
          return;
        }
      }
      setSpkList(imported);
      showToast(`Berhasil mengimpor ${imported.length} data SPK ke Supabase.`);
    } catch (err) {
      showToast(`Gagal membaca file: ${err.message}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleResetData = async () => {
    if (!window.confirm('Kembalikan data ke 80 SPK awal dari laporan? (Soft file PDF yang sudah diunggah akan tetap dipertahankan)')) return;

    const pdfByNomorSpk = new Map();
    const pdfById = new Map();

    const registerPdfMeta = (row) => {
      const fileUrl = getSafeFileUrl(row);
      if (!fileUrl) return;
      const meta = {
        file: fileUrl,
        file_url: typeof row.file_url === 'string' && row.file_url.trim() ? row.file_url.trim() : fileUrl,
        file_name: typeof row.file_name === 'string' ? row.file_name : '',
      };
      const nomorKey = String(row.nomor_spk || row.no_spk || row.nomorSpk || '').trim();
      if (nomorKey) pdfByNomorSpk.set(nomorKey, meta);
      if (row.id) pdfById.set(row.id, meta);
    };

    // Gunakan state lokal terlebih dahulu sebagai cadangan, lalu timpa dengan data terbaru dari Supabase
    spkList.forEach(registerPdfMeta);

    if (isSupabaseConfigured && supabase) {
      const { data: existingRows, error: fetchErr } = await supabase.from('spk').select('*');
      if (fetchErr) {
        showToast(`Gagal membaca data PDF saat ini dari Supabase: ${fetchErr.message}`);
        return;
      }
      if (Array.isArray(existingRows)) {
        existingRows.forEach(registerPdfMeta);
      }
    }

    const mergedInitial = SPK_UP8_INITIAL.map((item) => {
      const nomorKey = String(item.nomorSpk || '').trim();
      const preserved = (nomorKey && pdfByNomorSpk.get(nomorKey)) || pdfById.get(item.id);
      if (!preserved) return item;
      return {
        ...item,
        file: preserved.file,
        file_url: preserved.file_url,
        file_name: preserved.file_name,
      };
    });

    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase
        .from('spk')
        .upsert(mergedInitial.map((item) => spkToDb(item, true)), { onConflict: 'id' });

      if (error) {
        // Fallback jika kolom file_url / file_name belum ada di tabel spk
        const { error: fallbackErr } = await supabase
          .from('spk')
          .upsert(mergedInitial.map((item) => spkToDb(item, false)), { onConflict: 'id' });
        if (fallbackErr) {
          showToast(`Gagal reset data di Supabase: ${fallbackErr.message}`);
          return;
        }
      }
    }

    setSpkList(mergedInitial);
    showToast('Data dikembalikan ke dataset awal (80 SPK) di Supabase dengan soft file PDF tetap dipertahankan.');
  };

  // SVG Donut chart segments
  const donutSegments = useMemo(() => {
    const items = [
      { label: 'Aktif Aman (>30h)', value: stats.counts.ACTIVE, color: '#10b981' },
      { label: 'Kritis (7 Hari Selesai)', value: stats.counts.CRITICAL_H7, color: '#dc2626' },
      { label: 'Waspada (14 Hari)', value: stats.counts.WARNING_H30, color: '#f59e0b' },
      { label: 'Selesai', value: stats.counts.EXPIRED, color: '#94a3b8' },
      { label: 'Proses / Nota Dinas', value: stats.counts.PROSES + stats.counts.NOTA_DINAS + stats.counts.BELUM_LENGKAP, color: '#0284c7' },
    ];
    const total = Math.max(1, items.reduce((s, x) => s + x.value, 0));
    let offset = 0;
    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    return items.map((seg) => {
      const dash = (seg.value / total) * circumference;
      const out = { ...seg, dash, gap: circumference - dash, offset: -offset, pct: Math.round((seg.value / total) * 100) };
      offset += dash;
      return out;
    });
  }, [stats]);

  const uploadedPdfCount = useMemo(() => spkList.filter((x) => Boolean(getSafeFileUrl(x))).length, [spkList]);

  if (loadingAuth) {
    return (
      <div className="login-shell">
        <div style={{ color: '#ffffff', fontSize: 15, fontWeight: 600 }}>Memuat sesi aplikasi...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <div className="app-shell">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <img src="/pln-logo.png" alt="Logo PLN" className="brand-logo" />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src="/pln-es-up8.jpg"
              alt="Logo PLN ES UP8"
              style={{ width: 34, height: 34, borderRadius: 6, objectFit: 'cover', flexShrink: 0, background: '#fff' }}
            />
            <div>
              <div className="brand-title">MONITORING SPK</div>
              <div className="brand-sub">UP 8 SUMBAGUT • Executive</div>
            </div>
          </div>
        </div>

        <nav className="sidebar-nav">
          <button className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveTab('dashboard')}>
            <span className="nav-left"><LayoutDashboard size={17} /> Dashboard</span>
          </button>

          <button className={`nav-item ${activeTab === 'spk-up8' ? 'active' : ''}`} onClick={() => setActiveTab('spk-up8')}>
            <span className="nav-left"><Table2 size={17} /> Data SPK UP 8</span>
            <span className="nav-pill slate">{stats.counts.total}</span>
          </button>

          <button className={`nav-item ${activeTab === 'dokumen' ? 'active' : ''}`} onClick={() => setActiveTab('dokumen')}>
            <span className="nav-left"><FolderOpen size={17} /> Dokumen Digital</span>
            <span className="nav-pill slate">{uploadedPdfCount}</span>
          </button>

          <button className={`nav-item ${activeTab === 'alerts' ? 'active' : ''}`} onClick={() => setActiveTab('alerts')}>
            <span className="nav-left"><BellRing size={17} /> Alert Masa Kontrak</span>
            {criticalH7List.length > 0 ? (
              <span className="nav-pill red">{criticalH7List.length} H-1</span>
            ) : warningH30List.length > 0 ? (
              <span className="nav-pill amber">{warningH30List.length}</span>
            ) : (
              <span className="nav-pill slate">{activeAlerts.length}</span>
            )}
          </button>

          <button className={`nav-item ${activeTab === 'peralihan' ? 'active' : ''}`} onClick={() => setActiveTab('peralihan')}>
            <span className="nav-left"><RefreshCw size={17} /> Peralihan UP6→UP8</span>
            <span className="nav-pill slate">{enrichedPeralihan.length}</span>
          </button>

          <button className={`nav-item ${activeTab === 'anggaran' ? 'active' : ''}`} onClick={() => setActiveTab('anggaran')}>
            <span className="nav-left"><Wallet size={17} /> Anggaran AO/AI &amp; Vendor</span>
          </button>

          <button className={`nav-item ${activeTab === 'bermasalah' ? 'active' : ''}`} onClick={() => setActiveTab('bermasalah')}>
            <span className="nav-left"><FileWarning size={17} /> Data Bermasalah</span>
            <span className="nav-pill amber">{stats.bermasalah}</span>
          </button>

          {permissions.canSettings && (
            <button className={`nav-item ${activeTab === 'pengaturan' ? 'active' : ''}`} onClick={() => setActiveTab('pengaturan')}>
              <span className="nav-left"><Settings size={17} /> Pengaturan</span>
            </button>
          )}
        </nav>

        <div className="sidebar-footer">
          <div style={{ marginBottom: 10, paddingBottom: 10, borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>Login sebagai:</div>
            <div style={{ fontWeight: 700, fontSize: 13, color: '#ffffff', marginTop: 2 }}>{user.username}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
              <span className="role-badge-pill" style={{ background: currentRole?.badgeColor || '#0284c7' }}>
                {user.roleLabel}
              </span>
            </div>
          </div>
          <div><strong>Kode Warna Masa Berlaku:</strong></div>
          <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span>🟢 Hijau: Aktif Aman (&gt; 30 hr)</span>
            <span>🟡 Kuning: Waspada (14 hr)</span>
            <span>🔴 Merah: Kritis (7 hr selesai)</span>
            <span>⚪ Abu: Selesai (Tgl berakhir kontrak)</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-content">
        <header className="topbar">
          <div className="topbar-title">
            <h1>Contract &amp; Budget Monitoring System</h1>
            <p>PLN Electricity Services UP 8 Sumbagut • Total Portofolio: {formatRupiah(SUMMARY_REKAP.grandTotal.total)}</p>
          </div>

          <div className="topbar-actions">
            <div className="user-session-pill" title={currentRole?.description}>
              <span className="role-badge-pill" style={{ background: currentRole?.badgeColor || '#0284c7' }}>
                {user.roleLabel}
              </span>
              <span style={{ fontWeight: 600, color: '#0f172a' }}>{user.username}</span>
            </div>

            <div className="date-sim-box" title="Ubah tanggal acuan untuk melihat simulasi peringatan H-7">
              <Calendar size={14} color="#0284c7" />
              <span>Acuan:</span>
              <input type="date" value={refDate} onChange={(e) => setRefDate(e.target.value)} />
              <button
                className={`btn btn-sm ${refDate === '2026-12-16' ? 'btn-rose' : 'btn-outline'}`}
                onClick={() => setRefDate(refDate === '2026-12-16' ? getTodayStr() : '2026-12-16')}
                title="Toggle simulasi H-7 Desember 2026"
              >
                {refDate === '2026-12-16' ? 'Sim H-7 Des: ON' : 'Sim H-7 Des'}
              </button>
              <button
                className={`btn btn-sm ${refDate === '2027-01-25' ? 'btn-rose' : 'btn-outline'}`}
                onClick={() => setRefDate(refDate === '2027-01-25' ? getTodayStr() : '2027-01-25')}
                title="Toggle simulasi H-7 Januari 2027"
              >
                {refDate === '2027-01-25' ? 'Sim H-7 Jan: ON' : 'Sim H-7 Jan'}
              </button>
            </div>

            {permissions.canImportReset && (
              <>
                <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={handleImportExcel} />
                <button className="btn btn-outline" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={15} /> Import Excel
                </button>
              </>
            )}

            <button className="btn btn-emerald" onClick={() => exportToExcel(spkList, SPK_PERALIHAN_INITIAL, refDate, SUMMARY_REKAP)}>
              <FileSpreadsheet size={15} /> Export Excel
            </button>

            <button className="btn btn-rose" onClick={() => exportToPDF(filteredUp8, refDate, statusFilter === 'ALL' ? 'Semua SPK UP 8' : `Filter: ${statusFilter}`)}>
              <FileText size={15} /> Export PDF
            </button>

            <button className="btn btn-outline" onClick={() => { setActiveTab('dashboard'); logout(); }} title="Keluar dan ganti akun/role">
              <LogOut size={15} color="#dc2626" /> Logout
            </button>
          </div>
        </header>

        <main className="page-body">
          {toast && (
            <div style={{ background: '#0f172a', color: '#fff', padding: '10px 16px', borderRadius: 10, fontSize: 13, fontWeight: 600 }}>
              {toast}
            </div>
          )}

          {/* Global Warning Banner */}
          {criticalH7List.length > 0 ? (
            <div className="warning-banner critical">
              <div className="warning-left">
                <div className="pulse-dot" />
                <div>
                  <strong style={{ fontSize: 15, display: 'block' }}>
                    PERINGATAN KRITIS SPK AKAN BERAKHIR 7 HARI LAGI
                  </strong>
                  <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4 }}>
                    {criticalH7List.length} KONTRAK
                  </div>
                  <div style={{ marginTop: 6 }}>
                    <button
                      className="btn btn-sm btn-rose"
                      onClick={() => setActiveTab('alerts')}
                      style={{ fontWeight: 700 }}
                    >
                      LIHAT : KLIK
                    </button>
                  </div>
                </div>
              </div>
              {refDate !== getTodayStr() && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-sm btn-outline" onClick={() => setRefDate(getTodayStr())}>
                    <X size={14} /> Keluar Simulasi
                  </button>
                </div>
              )}
            </div>
          ) : warningH30List.length > 0 ? (
            <div className="warning-banner amber">
              <div className="warning-left">
                <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong style={{ fontSize: 14 }}>
                    WASPADA (14 HARI): {warningH30List.length} SPK Aktif Berakhir dalam 8–14 Hari ke Depan.
                  </strong>
                </div>
              </div>
              <button className="btn btn-sm btn-outline" onClick={() => setActiveTab('alerts')}>
                LIHAT : KLIK
              </button>
            </div>
          ) : (
            <div className="warning-banner safe">
              <div className="warning-left">
                <CheckCircle2 size={20} />
                <div>
                  <strong>Semua SPK aktif berada dalam status aman (&gt; 30 hari) pada tanggal acuan {formatTanggal(refDate)}.</strong>
                </div>
              </div>
            </div>
          )}

          {/* Legend Kode Warna */}
          <div className="legend-strip">
            <strong style={{ marginRight: 4 }}>Kode Warna SPK:</strong>
            <span className="badge badge-active">🟢 Aktif Aman (&gt; 30 Hari)</span>
            <span className="badge badge-warning">🟡 Waspada (14 Hari)</span>
            <span className="badge badge-critical">🔴 Kritis (7 Hari Selesai)</span>
            <span className="badge badge-expired">⚪ Selesai (Tgl Berakhir Kontrak)</span>
            <span className="badge badge-proses">🔵 Proses SPK</span>
            <span className="badge badge-nota">🟣 Nota Dinas</span>
          </div>

          {/* TAB 1: DASHBOARD */}
          {activeTab === 'dashboard' && (
            <>
              <div className="kpi-grid">
                <div className="kpi-card" onClick={() => { setStatusFilter('ALL'); setActiveTab('spk-up8'); }}>
                  <div className="kpi-top"><span>Total SPK UP 8</span><Table2 size={16} color="#0284c7" /></div>
                  <div className="kpi-value">{stats.counts.total}</div>
                  <div className="kpi-sub">Nilai Kontrak: {formatRupiahCompact(stats.totalNilai)}</div>
                </div>

                <div className="kpi-card" style={{ borderColor: '#6ee7b7' }} onClick={() => { setStatusFilter('ACTIVE'); setActiveTab('spk-up8'); }}>
                  <div className="kpi-top"><span style={{ color: '#065f46' }}>SPK Aktif Aman</span><CheckCircle2 size={16} color="#10b981" /></div>
                  <div className="kpi-value" style={{ color: '#059669' }}>{stats.counts.ACTIVE}</div>
                  <div className="kpi-sub">Masa berlaku &gt; 30 hari</div>
                </div>

                <div className="kpi-card" style={{ borderColor: '#fca5a5', background: stats.counts.CRITICAL_H7 > 0 ? '#fef2f2' : '#fff' }} onClick={() => setActiveTab('alerts')}>
                  <div className="kpi-top"><span style={{ color: '#b91c1c' }}>Kritis (7 Hari Selesai)</span><BellRing size={16} color="#dc2626" /></div>
                  <div className="kpi-value" style={{ color: '#dc2626' }}>{stats.counts.CRITICAL_H7}</div>
                  <div className="kpi-sub">Sisa ≤ 7 hari lagi</div>
                </div>

                <div className="kpi-card" style={{ borderColor: '#fcd34d' }} onClick={() => setActiveTab('alerts')}>
                  <div className="kpi-top"><span style={{ color: '#92400e' }}>Waspada (14 Hari)</span><Clock size={16} color="#f59e0b" /></div>
                  <div className="kpi-value" style={{ color: '#d97706' }}>{stats.counts.WARNING_H30}</div>
                  <div className="kpi-sub">Berakhir 8 – 14 hari lagi</div>
                </div>

                <div className="kpi-card" onClick={() => { setStatusFilter('EXPIRED'); setActiveTab('spk-up8'); }}>
                  <div className="kpi-top"><span>Selesai</span><Calendar size={16} color="#64748b" /></div>
                  <div className="kpi-value" style={{ color: '#475569' }}>{stats.counts.EXPIRED}</div>
                  <div className="kpi-sub">Tgl berakhir kontrak</div>
                </div>

                <div className="kpi-card" onClick={() => setActiveTab('dokumen')}>
                  <div className="kpi-top"><span>Soft File PDF</span><FileCheck2 size={16} color="#0284c7" /></div>
                  <div className="kpi-value">{uploadedPdfCount} / {stats.counts.total}</div>
                  <div className="kpi-sub">Dokumen SPK terunggah</div>
                </div>
              </div>

              {/* 2 Tabel Rekapitulasi Dashboard: UL & Mitra Kerja / Subkon */}
              <div className="rekap-grid-2">
                <DashboardRekapCard
                  title="Jumlah SPK & Nilai per Unit Layanan (UL)"
                  badgeText={`${ulRekap.uniqueCount} UL`}
                  badgeClass="rekap-badge rekap-badge-blue"
                  entityHeader="Unit Layanan (UL)"
                  barClass="rekap-bar-fill-blue"
                  summary={ulRekap}
                />
                <DashboardRekapCard
                  title="Jumlah SPK & Nilai per Mitra Kerja / Subkon"
                  badgeText={`${mitraRekap.uniqueCount} mitra`}
                  badgeClass="rekap-badge rekap-badge-purple"
                  entityHeader="Mitra Kerja / Subkon"
                  barClass="rekap-bar-fill-purple"
                  summary={mitraRekap}
                />
              </div>

              {/* Penyerapan Anggaran AO & AI */}
              <div className="card">
                <div className="card-header">
                  <div>
                    <h3 className="card-title">Penyerapan Anggaran Operasi (AO) &amp; Investasi (AI)</h3>
                    <span style={{ fontSize: 12, color: '#64748b' }}>
                      Total Pagu: {formatRupiahCompact(stats.totalPagu)} • Total Realisasi SPK: {formatRupiahCompact(stats.totalNilai)} ({stats.pctTotal.toFixed(1)}%)
                    </span>
                  </div>
                  {permissions.canEditBudget && (
                    <button className="btn btn-sm btn-outline" onClick={() => setBudgetModalOpen(true)}>
                      <Edit3 size={13} /> Atur Pagu AO / AI
                    </button>
                  )}
                </div>

                <div className="budget-grid">
                  <div className="budget-card ao">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <strong style={{ fontSize: 14, color: '#0369a1' }}>AO — Anggaran Operasi</strong>
                        <div style={{ fontSize: 12, color: '#64748b' }}>{stats.countAO} SPK terdaftar</div>
                      </div>
                      <span className="badge badge-proses">{stats.pctAO.toFixed(1)}% Terserap</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span>Realisasi: <strong>{formatRupiahFull(stats.realisasiAO)}</strong></span>
                      <span>Pagu: <strong>{formatRupiahFull(stats.paguAO)}</strong></span>
                    </div>
                    <div className="budget-track">
                      <div className="budget-fill-ao" style={{ width: `${Math.min(100, stats.pctAO)}%` }} />
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      Sisa Anggaran AO: <strong>{formatRupiahFull(Math.max(0, stats.paguAO - stats.realisasiAO))}</strong>
                    </div>
                  </div>

                  <div className="budget-card ai">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <strong style={{ fontSize: 14, color: '#b45309' }}>AI — Anggaran Investasi</strong>
                        <div style={{ fontSize: 12, color: '#64748b' }}>{stats.countAI} SPK terdaftar</div>
                      </div>
                      <span className="badge badge-warning">{stats.pctAI.toFixed(1)}% Terserap</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span>Realisasi: <strong>{formatRupiahFull(stats.realisasiAI)}</strong></span>
                      <span>Pagu: <strong>{formatRupiahFull(stats.paguAI)}</strong></span>
                    </div>
                    <div className="budget-track">
                      <div className="budget-fill-ai" style={{ width: `${Math.min(100, stats.pctAI)}%` }} />
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      Sisa Anggaran AI: <strong>{formatRupiahFull(Math.max(0, stats.paguAI - stats.realisasiAI))}</strong>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid-2" style={{ alignItems: 'start' }}>
                {/* Donut Status */}
                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">Distribusi Status &amp; Kode Warna SPK UP 8</h3>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 24 }}>
                    <svg width="140" height="140" viewBox="0 0 140 140">
                      <g transform="rotate(-90 70 70)">
                        {donutSegments.map((s) => (
                          <circle
                            key={s.label}
                            cx="70"
                            cy="70"
                            r="52"
                            fill="transparent"
                            stroke={s.color}
                            strokeWidth="22"
                            strokeDasharray={`${s.dash} ${s.gap}`}
                            strokeDashoffset={s.offset}
                          />
                        ))}
                      </g>
                      <text x="70" y="66" textAnchor="middle" fontSize="20" fontWeight="800" fill="#0f172a">
                        {stats.counts.total}
                      </text>
                      <text x="70" y="83" textAnchor="middle" fontSize="11" fill="#64748b">
                        Total SPK
                      </text>
                    </svg>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {donutSegments.map((s) => (
                        <div key={s.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ width: 10, height: 10, borderRadius: 3, background: s.color, display: 'inline-block' }} />
                            {s.label}
                          </span>
                          <strong>{s.value} ({s.pct}%)</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Kategori Pekerjaan */}
                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">Kategori Pekerjaan (Jumlah SPK)</h3>
                  </div>
                  {stats.kategoriArr.map((k) => (
                    <div key={k.name} className="bar-row">
                      <div className="bar-label">
                        <span>{k.name}</span>
                        <strong>{k.count} SPK</strong>
                      </div>
                      <div className="bar-track">
                        <div className="bar-fill" style={{ width: `${Math.round((k.count / stats.counts.total) * 100)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Realisasi & Penyerapan per Kode Anggaran */}
              <div className="card">
                <div className="card-header">
                  <div>
                    <h3 className="card-title">Realisasi &amp; Penyerapan per Kode Anggaran</h3>
                    <span style={{ fontSize: 12, color: '#64748b' }}>
                      Jumlah SPK dan nilai SPK (terserap) terhadap pagu awal tiap kode anggaran
                    </span>
                  </div>
                  {permissions.canEditBudget && (
                    <button className="btn btn-sm btn-outline" onClick={() => setPrkModalOpen(true)}>
                      <Edit3 size={13} /> Atur Pagu Kode
                    </button>
                  )}
                </div>

                {/* 5 KPI Mini-Cards */}
                <div className="kpi-grid" style={{ marginBottom: 16 }}>
                  <div className="kpi-card" style={{ padding: '12px 14px', cursor: 'default' }}>
                    <div className="kpi-top"><span>Total Pagu Awal</span></div>
                    <div className="kpi-value" style={{ fontSize: 18 }}>{formatRupiah(stats.totalPrkPagu)}</div>
                  </div>
                  <div className="kpi-card" style={{ padding: '12px 14px', cursor: 'default' }}>
                    <div className="kpi-top"><span>Total Nilai SPK (Terserap)</span></div>
                    <div className="kpi-value" style={{ fontSize: 18, color: '#0284c7' }}>{formatRupiah(stats.totalPrkTerserap)}</div>
                  </div>
                  <div className="kpi-card" style={{ padding: '12px 14px', cursor: 'default' }}>
                    <div className="kpi-top"><span>Sisa Pagu</span></div>
                    <div className="kpi-value" style={{ fontSize: 18, color: stats.totalPrkSisa < 0 ? '#dc2626' : '#059669' }}>
                      {stats.totalPrkSisa < 0 ? `(${formatRupiah(Math.abs(stats.totalPrkSisa))})` : formatRupiah(stats.totalPrkSisa)}
                    </div>
                  </div>
                  <div className="kpi-card" style={{ padding: '12px 14px', cursor: 'default' }}>
                    <div className="kpi-top"><span>Persentase Penyerapan</span></div>
                    <div className="kpi-value" style={{ fontSize: 18 }}>{stats.totalPrkPct.toFixed(1)}%</div>
                  </div>
                  <div className="kpi-card" style={{ padding: '12px 14px', cursor: 'default' }}>
                    <div className="kpi-top"><span>Total Jumlah SPK</span></div>
                    <div className="kpi-value" style={{ fontSize: 18 }}>{stats.counts.total} SPK</div>
                  </div>
                </div>

                {/* 2 Grafik: Nilai SPK per Kode Anggaran (Pie) & Jumlah SPK per Kode Anggaran (Bar) */}
                <div className="grid-2" style={{ marginBottom: 16 }}>
                  <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, background: '#f8fafc' }}>
                    <h4 style={{ margin: '0 0 12px', fontSize: 13.5, fontWeight: 700 }}>Nilai SPK per Kode Anggaran</h4>
                    {(() => {
                      const activePrk = stats.prkAbsorption.filter((x) => x.terserap > 0);
                      const totalVal = Math.max(1, activePrk.reduce((s, x) => s + x.terserap, 0));
                      const palette = ['#10b981', '#8b5cf6', '#06b6d4', '#f59e0b', '#ec4899', '#3b82f6'];
                      const r = 46;
                      const c = 2 * Math.PI * r;
                      let offset = 0;
                      const segs = activePrk.map((x, idx) => {
                        const dash = (x.terserap / totalVal) * c;
                        const out = {
                          ...x,
                          color: palette[idx % palette.length],
                          dash,
                          gap: c - dash,
                          offset: -offset,
                          sharePct: (x.terserap / totalVal) * 100,
                        };
                        offset += dash;
                        return out;
                      });
                      if (segs.length === 0) {
                        return <div style={{ fontSize: 12.5, color: '#64748b' }}>Belum ada nilai SPK terserap.</div>;
                      }
                      return (
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 18 }}>
                          <svg width="120" height="120" viewBox="0 0 120 120" style={{ flexShrink: 0 }}>
                            <g transform="rotate(-90 60 60)">
                              {segs.map((s) => (
                                <circle
                                  key={s.kode}
                                  cx="60"
                                  cy="60"
                                  r={r}
                                  fill="transparent"
                                  stroke={s.color}
                                  strokeWidth="24"
                                  strokeDasharray={`${s.dash} ${s.gap}`}
                                  strokeDashoffset={s.offset}
                                />
                              ))}
                            </g>
                          </svg>
                          <div style={{ flex: 1, minWidth: 180, display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {segs.map((s) => (
                              <div key={s.kode} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: s.color, display: 'inline-block' }} />
                                  {s.kode} {s.nama}
                                </span>
                                <strong>{s.sharePct.toFixed(1)}%</strong>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, background: '#f8fafc' }}>
                    <h4 style={{ margin: '0 0 12px', fontSize: 13.5, fontWeight: 700 }}>Jumlah SPK per Kode Anggaran</h4>
                    {(() => {
                      const withSpk = stats.prkAbsorption.filter((x) => x.jumlahSpk > 0).sort((a, b) => b.jumlahSpk - a.jumlahSpk);
                      const maxSpk = Math.max(1, ...withSpk.map((x) => x.jumlahSpk));
                      if (withSpk.length === 0) {
                        return <div style={{ fontSize: 12.5, color: '#64748b' }}>Belum ada data SPK.</div>;
                      }
                      return withSpk.map((x) => (
                        <div key={x.kode} className="bar-row" style={{ marginBottom: 8 }}>
                          <div className="bar-label" style={{ fontSize: 12 }}>
                            <span>{x.kode} — {x.nama}</span>
                            <strong>{x.jumlahSpk} SPK</strong>
                          </div>
                          <div className="bar-track" style={{ height: 8 }}>
                            <div className="bar-fill" style={{ width: `${Math.round((x.jumlahSpk / maxSpk) * 100)}%` }} />
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                </div>

                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Kode</th>
                        <th>Nama Anggaran</th>
                        <th>Pagu Awal (Rp)</th>
                        <th>Jumlah SPK</th>
                        <th>Nilai SPK / Terserap (Rp)</th>
                        <th>Sisa Pagu (Rp)</th>
                        <th style={{ minWidth: 160 }}>Persentase Penyerapan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.prkAbsorption.map((row) => {
                        const isOver = row.sisa < 0;
                        return (
                          <tr key={row.kode}>
                            <td><strong>{row.kode}</strong></td>
                            <td>{row.nama}</td>
                            <td style={{ whiteSpace: 'nowrap' }}>{formatRupiah(row.pagu)}</td>
                            <td>{row.jumlahSpk}</td>
                            <td style={{ whiteSpace: 'nowrap', fontWeight: 600, color: '#0284c7' }}>
                              {formatRupiah(row.terserap)}
                            </td>
                            <td style={{ whiteSpace: 'nowrap', fontWeight: 700, color: isOver ? '#dc2626' : '#059669' }}>
                              {isOver ? `(${formatRupiah(Math.abs(row.sisa))})` : formatRupiah(row.sisa)}
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <div className="bar-track" style={{ height: 8, flex: 1 }}>
                                  <div
                                    className="bar-fill"
                                    style={{
                                      width: `${Math.min(100, row.pct)}%`,
                                      background: isOver ? '#dc2626' : row.pct >= 80 ? '#f59e0b' : '#10b981',
                                    }}
                                  />
                                </div>
                                <span style={{ fontSize: 12, fontWeight: 700, minWidth: 44, textAlign: 'right', color: isOver ? '#dc2626' : '#334155' }}>
                                  {row.pct.toFixed(1)}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr style={{ background: '#f8fafc', fontWeight: 700 }}>
                        <td colSpan={2}>TOTAL</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatRupiah(stats.totalPrkPagu)}</td>
                        <td>{stats.counts.total}</td>
                        <td style={{ whiteSpace: 'nowrap', color: '#0284c7' }}>{formatRupiah(stats.totalPrkTerserap)}</td>
                        <td style={{ whiteSpace: 'nowrap', color: stats.totalPrkSisa < 0 ? '#dc2626' : '#059669' }}>
                          {formatRupiah(stats.totalPrkSisa)}
                        </td>
                        <td>{stats.totalPrkPct.toFixed(1)}%</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <p style={{ margin: '10px 0 0', fontSize: 11.5, color: '#64748b', lineHeight: 1.5 }}>
                  Nilai SPK, pagu, dan sisa pagu diambil dari data penyerapan Anda. Urutan kolom mengikuti alur anggaran:{' '}
                  <strong>Pagu Awal → Jumlah SPK → Nilai SPK (terserap) → Sisa Pagu → % Penyerapan</strong>. Sisa pagu dan persentase terhitung otomatis.
                </p>
              </div>

              {/* Tabel Prioritas SPK Aktif & Mendekati Berakhir */}
              <div className="card">
                <div className="card-header">
                  <div>
                    <h3 className="card-title">Prioritas Monitoring SPK Aktif &amp; Mendekati Berakhir</h3>
                    <span style={{ fontSize: 12, color: '#64748b' }}>Diurutkan dari sisa hari paling sedikit pada tanggal acuan {formatTanggal(refDate)}</span>
                  </div>
                  <button className="btn btn-sm btn-outline" onClick={() => setActiveTab('alerts')}>
                    Lihat Semua ({activeAlerts.length} SPK Aktif)
                  </button>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Status Warna</th>
                        <th>No SPK</th>
                        <th>Vendor / Mitra</th>
                        <th>Uraian Pekerjaan</th>
                        <th>Berakhir</th>
                        <th>Nilai SPK</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeAlerts.slice(0, 10).map((item) => (
                        <tr key={item.id} className={getRowClass(item.status.code)}>
                          <td><StatusBadge status={item.status} /></td>
                          <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{item.nomorSpk}</td>
                          <td>{item.vendor || '-'}</td>
                          <td style={{ maxWidth: 340 }}>{item.uraian}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{formatTanggal(item.berakhir)}</td>
                          <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{formatRupiah(item.nilaiSpk)}</td>
                        </tr>
                      ))}
                      {activeAlerts.length === 0 && (
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                            Tidak ada SPK aktif pada tanggal acuan {formatTanggal(refDate)}.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* TAB 2: DATA SPK UP 8 */}
          {activeTab === 'spk-up8' && (
            <div className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Database Monitoring SPK UP 8 ({filteredUp8.length} dari {spkList.length} SPK)</h3>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {permissions.canCreate && (
                    <button className="btn btn-sm btn-primary" onClick={() => setModalItem({ ul: '', kodeAnggaran: '', jenisAnggaran: '', progresLakdan: 'SELESAI SPK', keterangan: 'SUDAH INPUT HOME', mulai: refDate, berakhir: '' })}>
                      <Plus size={14} /> Tambah SPK
                    </button>
                  )}
                  {permissions.canImportReset && (
                    <button className="btn btn-sm btn-outline" onClick={handleResetData}>
                      <RefreshCw size={14} /> Reset Data Awal
                    </button>
                  )}
                </div>
              </div>

              <div className="filter-bar">
                <input
                  className="input-search"
                  placeholder="Cari No SPK, uraian pekerjaan, atau nama vendor..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <select className="select-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="ALL">Semua Kode Warna</option>
                  <option value="CRITICAL_H7">🔴 Kritis (7 Hari Selesai)</option>
                  <option value="WARNING_H30">🟡 Waspada (14 Hari)</option>
                  <option value="ACTIVE">🟢 Aktif Aman (&gt;30h)</option>
                  <option value="EXPIRED">⚪ Selesai (Tgl Berakhir Kontrak)</option>
                  <option value="PROSES">🔵 Proses SPK</option>
                  <option value="NOTA_DINAS">🟣 Nota Dinas</option>
                  <option value="BELUM_LENGKAP">Tanggal Kosong</option>
                </select>
                <select className="select-filter" value={prkFilter} onChange={(e) => setPrkFilter(e.target.value)}>
                  <option value="ALL">Semua Kode Anggaran</option>
                  <option value="1000">1000 - BTKL</option>
                  <option value="2001">2001 - ALKER (Alat Kerja)</option>
                  <option value="2002">2002 - MATERIAL</option>
                  <option value="3000">3000 - KENDARAAN (BBM &amp; Sewa)</option>
                  <option value="4000">4000 - PEMELIHARAAN</option>
                  <option value="6001">6001 - HONORARIUM</option>
                  <option value="6002">6002 - PERJALANAN DINAS</option>
                  <option value="6003">6003 - PEMELIHARAAN DAN PENUNJANG</option>
                  <option value="6004">6004 - BAHAN MAKANAN KONSUMSI</option>
                  <option value="6005">6005 - ASURANSI</option>
                  <option value="7000">7000 - SUBKON (Subkontraktor)</option>
                  <option value="8000">8000 - DENDA</option>
                  <option value="9000">9000 - BPP AFILIASI LAINNYA</option>
                  <option value="9009">9009 - BIAYA PENGELOLAAN TENAGA KERJA</option>
                </select>
                <select className="select-filter" value={jenisFilter} onChange={(e) => setJenisFilter(e.target.value)}>
                  <option value="ALL">Semua Jenis (AO &amp; AI)</option>
                  <option value="AO">AO (Anggaran Operasi)</option>
                  <option value="AI">AI (Anggaran Investasi)</option>
                </select>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>No</th>
                      <th>Kode Warna &amp; Status</th>
                      <th>UL</th>
                      <th>Jenis</th>
                      <th>Kode Anggaran</th>
                      <th>Nomor SPK</th>
                      <th>Uraian Pekerjaan</th>
                      <th>Mitra / Vendor</th>
                      <th>DPP (Rp)</th>
                      <th>PPN (Rp)</th>
                      <th>Nilai SPK (Rp)</th>
                      <th>Mulai</th>
                      <th>Berakhir</th>
                      <th>Soft File SPK &amp; Download</th>
                      {(permissions.canEdit || permissions.canDelete) && <th>Aksi</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUp8.map((item, idx) => (
                      <tr key={item.id} className={getRowClass(item.status.code)}>
                        <td><td>{idx + 1}</td></td>
                        <td><StatusBadge status={item.status} /></td>
                        <td style={{ whiteSpace: 'nowrap' }}>{item.ul || '-'}</td>
                        <td>
                          <span className={`badge ${item.jenisAnggaran === 'AI' ? 'badge-warning' : 'badge-proses'}`}>
                            {item.jenisAnggaran || 'AO'}
                          </span>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{item.kodeAnggaran || '-'}</td>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{item.nomorSpk}</td>
                        <td style={{ minWidth: 240, maxWidth: 320 }}>{item.uraian}</td>
                        <td style={{ minWidth: 160 }}>{item.vendor || <span style={{ color: '#dc2626', fontWeight: 600 }}>Kosong</span>}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatRupiah(item.dppVal)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatRupiah(item.ppnVal)}</td>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 700 }}>{formatRupiah(item.nilaiSpk)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatTanggal(item.mulai)}</td>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{formatTanggal(item.berakhir)}</td>
                        <td style={{ minWidth: 220 }}>
                          <SpkActionButtons
                            item={item}
                            refDate={refDate}
                            canUpload={permissions.canUpload}
                            canDownload={permissions.canDownload}
                            canDeletePdf={permissions.canDelete}
                            onUploadPdf={handleUploadSpkPdf}
                            onPreviewSpk={(spkItem) => setPreviewSpk(spkItem)}
                            onDownloadPdf={handleDownloadPdf}
                            onDeletePdf={handleDeletePdf}
                          />
                        </td>
                        {(permissions.canEdit || permissions.canDelete) && (
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {permissions.canEdit && (
                              <button className="btn btn-sm btn-outline" onClick={() => setModalItem(item)} title="Edit SPK" style={{ marginRight: 4 }}>
                                <Edit3 size={13} />
                              </button>
                            )}
                            {permissions.canDelete && (
                              <button className="btn btn-sm btn-outline" onClick={() => handleDelete(item.id, item.nomorSpk)} title="Hapus SPK">
                                <Trash2 size={13} color="#dc2626" />
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: DOKUMEN DIGITAL (UPLOAD & DOWNLOAD PDF SPK) */}
          {activeTab === 'dokumen' && (
            <div className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Pengelolaan Dokumen Digital (Soft File SPK PDF)</h3>
                  <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#64748b' }}>
                    {uploadedPdfCount} dari {spkList.length} SPK sudah memiliki soft file PDF. Unggah file PDF per SPK, lihat pratinjau langsung, atau unduh dalam format PDF / CSV / Excel.
                  </p>
                </div>
              </div>

              <div className="filter-bar">
                <input
                  className="input-search"
                  placeholder="Cari Nomor SPK, uraian pekerjaan, atau vendor..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>No</th>
                      <th>Nomor SPK</th>
                      <th>Uraian Pekerjaan</th>
                      <th>Vendor</th>
                      <th>Status Dokumen</th>
                      <th>Aksi Soft File &amp; Download</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUp8.map((item) => {
                      const hasRemotePdf = Boolean(getSafeFileUrl(item));
                      return (
                        <tr key={item.id}>
                          <td>{item.no}</td>
                          <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{item.nomorSpk}</td>
                          <td style={{ minWidth: 250 }}>{item.uraian}</td>
                          <td>{item.vendor || '-'}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {hasRemotePdf ? (
                              <div>
                                <span className="badge badge-active">PDF Tersedia</span>
                                <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>
                                  {getSafeFileName(item)}
                                </div>
                              </div>
                            ) : (
                              <span className="badge badge-expired">Belum Upload</span>
                            )}
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <SpkActionButtons
                                item={item}
                                refDate={refDate}
                                canUpload={permissions.canUpload}
                                canDownload={permissions.canDownload}
                                canDeletePdf={permissions.canDelete}
                                onUploadPdf={handleUploadSpkPdf}
                                onPreviewSpk={(spkItem) => setPreviewSpk(spkItem)}
                                onDownloadPdf={handleDownloadPdf}
                                onDeletePdf={handleDeletePdf}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: ALERT H-1 & MASA KONTRAK */}
          {activeTab === 'alerts' && (
            <div className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Monitoring Kritis 7 Hari &amp; Waspada 14 Hari</h3>
                  <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#64748b' }}>
                    Menampilkan seluruh SPK yang masih berlaku per {formatTanggal(refDate)} ({activeAlerts.length} SPK aktif).
                  </p>
                </div>
                <button className="btn btn-sm btn-rose" onClick={() => exportToPDF(activeAlerts, refDate, 'Monitoring SPK Aktif & Warning H-1')}>
                  <FileText size={14} /> Export PDF Alert
                </button>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>No</th>
                      <th>Status Peringatan</th>
                      <th>Sisa Hari</th>
                      <th>Nomor SPK</th>
                      <th>Vendor / Mitra</th>
                      <th>Uraian Pekerjaan</th>
                      <th>Mulai</th>
                      <th>Berakhir</th>
                      <th>Nilai SPK</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeAlerts.map((item) => (
                      <tr key={item.id} className={getRowClass(item.status.code)}>
                        <td>{item.no}</td>
                        <td><StatusBadge status={item.status} /></td>
                        <td style={{ fontWeight: 800, whiteSpace: 'nowrap', color: item.status.code === 'CRITICAL_H7' ? '#dc2626' : item.status.code === 'WARNING_H30' ? '#d97706' : '#059669' }}>
                          {item.status.sisaHari} hari
                        </td>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{item.nomorSpk}</td>
                        <td>{item.vendor || '-'}</td>
                        <td style={{ minWidth: 260 }}>{item.uraian}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatTanggal(item.mulai)}</td>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 700 }}>{formatTanggal(item.berakhir)}</td>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{formatRupiah(item.nilaiSpk)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: PERALIHAN UP6 -> UP8 */}
          {activeTab === 'peralihan' && (
            <div className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Data SPK Peralihan UP 6 ke UP 8 ({enrichedPeralihan.length} Entri)</h3>
                  <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#64748b' }}>
                    Total Nilai Kontrak: {formatRupiah(SUMMARY_REKAP.peralihan.totalNilai)} • Sudah Ber-PA: {formatRupiah(SUMMARY_REKAP.peralihan.totalSudahBerPa)} • Menunggu Approval: {formatRupiah(SUMMARY_REKAP.peralihan.totalMenungguApproval)}
                  </p>
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>No</th>
                      <th>Status</th>
                      <th>Nomor SPK</th>
                      <th>Perihal Pekerjaan</th>
                      <th>Unit Layanan</th>
                      <th>Vendor</th>
                      <th>Nilai Kontrak</th>
                      <th>Tagihan UP 8</th>
                      <th>Beban UP 6</th>
                      <th>Berakhir</th>
                      <th>No Amandemen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {enrichedPeralihan.map((item) => (
                      <tr key={item.id} className={getRowClass(item.status.code)}>
                        <td>{item.no}</td>
                        <td><StatusBadge status={item.status} /></td>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{item.nomorSpk}</td>
                        <td style={{ minWidth: 260 }}>{item.perihal}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{item.unitLayanan}</td>
                        <td>{item.vendor}</td>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{formatRupiah(item.nilaiKontrak)}</td>
                        <td style={{ whiteSpace: 'nowrap', color: '#0284c7', fontWeight: 600 }}>{formatRupiah(item.nilaiTagihan)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatRupiah(item.up6)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatTanggal(item.berakhir)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div>{item.amdManual}</div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>{item.statusAmd}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 6: ANGGARAN AO/AI & VENDOR */}
          {activeTab === 'anggaran' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="card">
                <div className="card-header">
                  <div>
                    <h3 className="card-title">Realisasi &amp; Penyerapan Anggaran AO vs AI</h3>
                    <span style={{ fontSize: 12, color: '#64748b' }}>Klik tombol Atur Pagu untuk menyesuaikan target anggaran AO &amp; AI</span>
                  </div>
                  {permissions.canEditBudget && (
                    <button className="btn btn-sm btn-primary" onClick={() => setBudgetModalOpen(true)}>
                      <Edit3 size={13} /> Atur Pagu AO &amp; AI
                    </button>
                  )}
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Jenis Anggaran</th>
                        <th>Jumlah SPK</th>
                        <th>Pagu Anggaran</th>
                        <th>Realisasi (Nilai SPK)</th>
                        <th>Sisa Anggaran</th>
                        <th>Penyerapan (%)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td><strong>AO — Anggaran Operasi</strong></td>
                        <td>{stats.countAO} SPK</td>
                        <td>{formatRupiah(stats.paguAO)} ({formatRupiahCompact(stats.paguAO)})</td>
                        <td style={{ fontWeight: 700, color: '#0284c7' }}>{formatRupiah(stats.realisasiAO)} ({formatRupiahCompact(stats.realisasiAO)})</td>
                        <td>{formatRupiah(Math.max(0, stats.paguAO - stats.realisasiAO))}</td>
                        <td><span className="badge badge-proses">{stats.pctAO.toFixed(2)}%</span></td>
                      </tr>
                      <tr>
                        <td><strong>AI — Anggaran Investasi</strong></td>
                        <td>{stats.countAI} SPK</td>
                        <td>{formatRupiah(stats.paguAI)} ({formatRupiahCompact(stats.paguAI)})</td>
                        <td style={{ fontWeight: 700, color: '#d97706' }}>{formatRupiah(stats.realisasiAI)} ({formatRupiahCompact(stats.realisasiAI)})</td>
                        <td>{formatRupiah(Math.max(0, stats.paguAI - stats.realisasiAI))}</td>
                        <td><span className="badge badge-warning">{stats.pctAI.toFixed(2)}%</span></td>
                      </tr>
                      <tr style={{ background: '#f8fafc', fontWeight: 700 }}>
                        <td>TOTAL AO + AI</td>
                        <td>{stats.counts.total} SPK</td>
                        <td>{formatRupiah(stats.totalPagu)} ({formatRupiahCompact(stats.totalPagu)})</td>
                        <td>{formatRupiah(stats.totalNilai)} ({formatRupiahCompact(stats.totalNilai)})</td>
                        <td>{formatRupiah(Math.max(0, stats.totalPagu - stats.totalNilai))}</td>
                        <td>{stats.pctTotal.toFixed(2)}%</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid-2">
                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">Rekap PRK — DATA SPK UP 8</h3>
                    <strong>{formatRupiah(SUMMARY_REKAP.up8.totalNilai)}</strong>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>PRK</th><th>Kategori</th><th>Jumlah</th><th>Total Nilai</th></tr>
                      </thead>
                      <tbody>
                        {SUMMARY_REKAP.up8.prk.map((p) => (
                          <tr key={p.kode}>
                            <td><strong>{p.kode}</strong></td>
                            <td>{p.kategori}</td>
                            <td>{p.jumlah} kontrak</td>
                            <td style={{ fontWeight: 600 }}>{formatRupiah(p.nilai)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">Rekap PRK — PERALIHAN UP6 KE UP8</h3>
                    <strong>{formatRupiah(SUMMARY_REKAP.peralihan.totalNilai)}</strong>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>PRK</th><th>Kategori</th><th>Jumlah</th><th>Total Nilai</th></tr>
                      </thead>
                      <tbody>
                        {SUMMARY_REKAP.peralihan.prk.map((p) => (
                          <tr key={p.kode}>
                            <td><strong>{p.kode}</strong></td>
                            <td>{p.kategori}</td>
                            <td>{p.jumlah} kontrak</td>
                            <td style={{ fontWeight: 600 }}>{formatRupiah(p.nilai)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-header">
                  <h3 className="card-title"><Building2 size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />Rekap Kinerja &amp; Nilai Kontrak per Vendor (SPK UP 8)</h3>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>No</th><th>Nama Vendor / Mitra</th><th>Jumlah SPK</th><th>SPK Aktif</th><th>Kritis (7 Hari)</th><th>Total Nilai Kontrak</th></tr>
                    </thead>
                    <tbody>
                      {vendorRekap.map((v, idx) => (
                        <tr key={v.vendor}>
                          <td>{idx + 1}</td>
                          <td style={{ fontWeight: 600 }}>{v.vendor}</td>
                          <td>{v.jumlah}</td>
                          <td><span className="badge badge-active">{v.aktif} Aktif</span></td>
                          <td>{v.kritis > 0 ? <span className="badge badge-critical">{v.kritis} Kritis</span> : '-'}</td>
                          <td style={{ fontWeight: 700 }}>{formatRupiah(v.nilai)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: DATA BERMASALAH */}
          {activeTab === 'bermasalah' && (
            <div className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Data SPK Belum Lengkap / Catatan Khusus ({stats.bermasalah} SPK)</h3>
                  <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#64748b' }}>
                    Otomatis mendeteksi nilai kontrak kosong, vendor kosong, tanggal belum terisi, atau catatan SKKO kurang.
                  </p>
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>No</th><th>Nomor SPK</th><th>Uraian</th><th>Vendor</th><th>Masalah Terdeteksi</th>{permissions.canEdit && <th>Aksi</th>}</tr>
                  </thead>
                  <tbody>
                    {enrichedUp8.filter((x) => x.issues.length > 0).map((item) => (
                      <tr key={item.id}>
                        <td>{item.no}</td>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{item.nomorSpk}</td>
                        <td>{item.uraian}</td>
                        <td>{item.vendor || '-'}</td>
                        <td>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {item.issues.map((iss) => (
                              <span key={iss} className="badge badge-warning">{iss}</span>
                            ))}
                          </div>
                        </td>
                        {permissions.canEdit && (
                          <td>
                            <button className="btn btn-sm btn-primary" onClick={() => setModalItem(item)}>Lengkapi</button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 8: PENGATURAN (KHUSUS ADMIN UP 8) */}
          {activeTab === 'pengaturan' && permissions.canSettings && (
            <div className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Pengaturan Sistem &amp; Manajemen Data (Khusus Admin UP 8)</h3>
                  <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#64748b' }}>
                    Kelola pagu anggaran AO/AI, reset data SPK ke dataset awal, dan informasi sesi aktif.
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <button className="btn btn-primary" onClick={() => setBudgetModalOpen(true)}>
                    <Edit3 size={15} /> Atur Pagu Anggaran AO &amp; AI
                  </button>
                  <button className="btn btn-outline" onClick={() => fileInputRef.current?.click()}>
                    <Upload size={15} /> Import Data SPK (Excel / CSV)
                  </button>
                  <button className="btn btn-rose" onClick={handleResetData}>
                    <RefreshCw size={15} /> Reset Data ke 80 SPK Awal
                  </button>
                </div>
                <div style={{ padding: 14, background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 13 }}>
                  <strong>Sesi Aktif:</strong> {user.username} — <span className="role-badge-pill" style={{ background: currentRole?.badgeColor }}>{user.roleLabel}</span>
                  <div style={{ marginTop: 6, color: '#64748b' }}>{currentRole?.description}</div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Modal Tambah / Edit SPK */}
      {modalItem && (
        <SpkModal item={modalItem} onClose={() => setModalItem(null)} onSave={handleSaveModal} />
      )}

      {/* Modal Atur Pagu AO & AI */}
      {budgetModalOpen && (
        <BudgetModal
          budget={budgetConfig}
          isLocked={isPaguLocked}
          onUnlock={() => {
            setIsPaguLocked(false);
            try { localStorage.setItem('pagu_locked', 'false'); } catch {}
          }}
          onClose={() => setBudgetModalOpen(false)}
          onSave={saveBudgetConfig}
        />
      )}

      {/* Modal Atur Pagu per Kode Anggaran */}
      {prkModalOpen && (
        <PrkBudgetModal
          prkBudgets={prkBudgets}
          onClose={() => setPrkModalOpen(false)}
          onSave={savePrkBudgets}
        />
      )}

      {/* Modal Detail & Preview SPK (Untuk semua role termasuk Viewer) */}
      {previewSpk && (
        <SpkDetailModal
          item={previewSpk}
          onClose={() => setPreviewSpk(null)}
          onOpenPdf={() => handleViewPdf(previewSpk)}
          onDownloadPdf={() => handleDownloadPdf(previewSpk)}
        />
      )}

      {/* Modal Preview PDF */}
      {pdfPreview && (
        <div className="modal-backdrop">
          <div className="pdf-modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16 }}>Soft File SPK: {pdfPreview.title}</h3>
                <span style={{ fontSize: 12, color: '#64748b' }}>{pdfPreview.fileName}</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-sm btn-emerald" onClick={() => handleDownloadPdf(pdfPreview.item)}>
                  <Download size={14} /> Download PDF
                </button>
                <button
                  className="btn btn-sm btn-outline"
                  onClick={() => {
                    URL.revokeObjectURL(pdfPreview.url);
                    setPdfPreview(null);
                  }}
                >
                  <X size={15} /> Tutup
                </button>
              </div>
            </div>
            <iframe title="Preview PDF SPK" src={pdfPreview.url} className="pdf-frame" />
          </div>
        </div>
      )}
    </div>
  );
}

function BudgetModal({ budget, isLocked, onUnlock, onClose, onSave }) {
  const [paguAO, setPaguAO] = useState(budget.paguAO);
  const [paguAI, setPaguAI] = useState(budget.paguAI);
  const [locked, setLocked] = useState(isLocked);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (locked) return;
    onSave({ paguAO: Number(paguAO) || 0, paguAI: Number(paguAI) || 0 });
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 460 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>Atur Pagu Anggaran AO &amp; AI</h3>
          <button className="btn btn-sm btn-outline" onClick={onClose}><X size={15} /></button>
        </div>
        <form onSubmit={handleSubmit} className="form-grid">
          <label className="form-field full">
            <span>Pagu Anggaran Operasi — AO (Rp) <span style={{ color: '#dc2626' }}>*</span></span>
            <input type="number" value={paguAO} onChange={(e) => setPaguAO(e.target.value)} />
            <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 400 }}>{formatRupiah(paguAO)} ({formatRupiahCompact(paguAO)})</span>
          </label>
          <label className="form-field full">
            <span>Pagu Anggaran Investasi — AI (Rp) <span style={{ color: '#dc2626' }}>*</span></span>
            <input type="number" value={paguAI} onChange={(e) => setPaguAI(e.target.value)} />
            <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 400 }}>{formatRupiah(paguAI)} ({formatRupiahCompact(paguAI)})</span>
          </label>
          <div className="form-field full" style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>Batal</button>
            {locked ? (
              <button
                type="button"
                className="btn btn-warning"
                onClick={() => {
                  setLocked(false);
                  if (onUnlock) onUnlock();
                }}
              >
                Buka Kunci Pagu
              </button>
            ) : (
              <button type="submit" className="btn btn-primary">Simpan &amp; Kunci Pagu</button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

function SpkModal({ item, onClose, onSave }) {
  const initialNilai = Number(item.nilaiSpk) || 0;
  const initialDpp = item.dpp !== undefined && item.dpp !== '' ? Number(item.dpp) : Math.round(initialNilai / 1.11);
  const initialPpn = item.ppn !== undefined && item.ppn !== '' ? Number(item.ppn) : initialNilai - initialDpp;

  const [form, setForm] = useState({
    id: item.id || '',
    ul: item.ul || '',
    kodeAnggaran: item.kodeAnggaran ?? '',
    jenisAnggaran: item.jenisAnggaran ?? '',
    nomorSpk: item.nomorSpk || '',
    uraian: item.uraian || '',
    vendor: item.vendor || '',
    dpp: initialDpp,
    ppn: initialPpn,
    nilaiSpk: initialNilai,
    mulai: item.mulai || '',
    berakhir: item.berakhir || '',
    progresLakdan: item.progresLakdan || 'SELESAI SPK',
    keterangan: item.keterangan || 'SUDAH INPUT HOME',
    catatan: item.catatan || '',
  });
  const [pdfFile, setPdfFile] = useState(null);
  const [formError, setFormError] = useState('');

  const handleDppChange = (raw) => {
    const dpp = Number(raw) || 0;
    const ppn = Math.round(dpp * 0.11);
    setForm((prev) => ({ ...prev, dpp, ppn, nilaiSpk: dpp + ppn }));
  };

  const handlePpnChange = (raw) => {
    const ppn = Number(raw) || 0;
    setForm((prev) => ({ ...prev, ppn, nilaiSpk: (Number(prev.dpp) || 0) + ppn }));
  };

  const handleNilaiChange = (raw) => {
    const nilaiSpk = Number(raw) || 0;
    const dpp = Math.round(nilaiSpk / 1.11);
    const ppn = nilaiSpk - dpp;
    setForm((prev) => ({ ...prev, dpp, ppn, nilaiSpk }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const requiredFields = [
      { key: 'nomorSpk', label: 'Nomor SPK' },
      { key: 'ul', label: 'UL (Unit Layanan)' },
      { key: 'jenisAnggaran', label: 'Jenis Anggaran (AO / AI)' },
      { key: 'kodeAnggaran', label: 'Kode Anggaran' },
      { key: 'uraian', label: 'Uraian Pekerjaan' },
      { key: 'dpp', label: 'DPP (Rp)' },
      { key: 'ppn', label: 'PPN 11% (Rp)' },
      { key: 'nilaiSpk', label: 'Nilai SPK Total' },
      { key: 'vendor', label: 'Mitra / Vendor' },
      { key: 'progresLakdan', label: 'Progres Lakdan' },
      { key: 'mulai', label: 'Tanggal Mulai' },
      { key: 'berakhir', label: 'Tanggal Berakhir' },
      { key: 'keterangan', label: 'Keterangan' },
      { key: 'catatan', label: 'Catatan Tambahan' },
    ];

    const missingFields = requiredFields.filter((field) => {
      const value = form[field.key];
      if (['dpp', 'ppn', 'nilaiSpk'].includes(field.key)) {
        return value === '' || value === null || value === undefined || Number(value) <= 0;
      }
      return !value || String(value).trim() === '';
    });

    if (!form.id && !pdfFile) { missingFields.push({ key: 'pdfFile', label: 'Upload Soft File SPK (PDF)' }); }

    if (missingFields.length > 0) {
      const daftarKosong = missingFields.map((f) => f.label).join(', ');
      setFormError(`Data belum lengkap! Harap isi: ${daftarKosong}.`);
      return;
    }

    setFormError('');
    onSave(
      {
        ...form,
        dpp: Number(form.dpp) || 0,
        ppn: Number(form.ppn) || 0,
        nilaiSpk: Number(form.nilaiSpk) || 0,
      },
      pdfFile
    );
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>{form.id ? 'Edit Data SPK' : 'Tambah SPK Baru'}</h3>
          <button className="btn btn-sm btn-outline" onClick={onClose}><X size={15} /></button>
        </div>
        {formError && (
          <div style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fca5a5', padding: '8px 12px', borderRadius: 8, fontSize: 12.5, fontWeight: 600, marginBottom: 12 }}>
            {formError}
          </div>
        )}
        <form onSubmit={handleSubmit} className="form-grid">
          <label className="form-field">
            <span>Nomor SPK <span style={{ color: '#dc2626' }}>*</span></span>
            <input required value={form.nomorSpk} onChange={(e) => setForm({ ...form, nomorSpk: e.target.value })} />
          </label>
          <label className="form-field">
            <span>UL (Unit Layanan) <span style={{ color: '#dc2626' }}>*</span></span>
            <input
              type="text"
              placeholder="Ketik UL (mis. UL Medan / Lubuk Pakam)"
              value={form.ul}
              onChange={(e) => setForm({ ...form, ul: e.target.value })}
            />
          </label>
          <label className="form-field">
            No Amandemen
            <input
              type="text"
              placeholder="Opsional (isi jika ada amandemen)"
              value={form.noAmandemen || ''}
              onChange={(e) => setForm({ ...form, noAmandemen: e.target.value })}
            />
          </label>
          <label className="form-field">
            Perihal Amandemen
            <input
              type="text"
              placeholder="Opsional (isi perihal amandemen)"
              value={form.perihalAmandemen || ''}
              onChange={(e) => setForm({ ...form, perihalAmandemen: e.target.value })}
            />
          </label>
          <label className="form-field">
            <span>Jenis Anggaran (AO / AI) <span style={{ color: '#dc2626' }}>*</span></span>
            <select required value={form.jenisAnggaran} onChange={(e) => setForm({ ...form, jenisAnggaran: e.target.value })}>
              <option value="">-- Pilih Jenis Anggaran --</option>
              <option value="AO">AO — Anggaran Operasi</option>
              <option value="AI">AI — Anggaran Investasi</option>
            </select>
          </label>
          <label className="form-field">
            <span>Kode Anggaran <span style={{ color: '#dc2626' }}>*</span></span>
            <select required value={form.kodeAnggaran} onChange={(e) => setForm({ ...form, kodeAnggaran: e.target.value })}>
              <option value="">-- Pilih Kode Anggaran --</option>
              <option value="1000 - BTKL">1000 - BTKL</option>
              <option value="2001 - ALKER">2001 - ALKER (Alat Kerja)</option>
              <option value="2002 - MATERIAL">2002 - MATERIAL</option>
              <option value="3000 - KENDARAAN">3000 - KENDARAAN (BBM &amp; Sewa)</option>
              <option value="4000 - PEMELIHARAAN">4000 - PEMELIHARAAN</option>
              <option value="6001 - HONORARIUM">6001 - HONORARIUM</option>
              <option value="6002 - PERJALANAN DINAS">6002 - PERJALANAN DINAS</option>
              <option value="6003 - PEMELIHARAAN DAN PENUNJANG">6003 - PEMELIHARAAN DAN PENUNJANG</option>
              <option value="6004 - BAHAN MAKANAN KONSUMSI">6004 - BAHAN MAKANAN KONSUMSI</option>
              <option value="6005 - ASURANSI">6005 - ASURANSI</option>
              <option value="7000 - SUBKON">7000 - SUBKON (Subkontraktor)</option>
              <option value="8000 - DENDA">8000 - DENDA</option>
              <option value="9000 - BPP AFILIASI LAINNYA">9000 - BPP AFILIASI LAINNYA</option>
              <option value="9009 - BIAYA PENGELOLAAN TENAGA KERJA">9009 - BIAYA PENGELOLAAN TENAGA KERJA</option>
            </select>
          </label>
          <label className="form-field full">
            <span>Uraian Pekerjaan <span style={{ color: '#dc2626' }}>*</span></span>
            <textarea rows={2} required value={form.uraian} onChange={(e) => setForm({ ...form, uraian: e.target.value })} />
          </label>
          <label className="form-field">
            <span>DPP (Rp) <span style={{ color: '#dc2626' }}>*</span></span>
            <input type="number" value={form.dpp} onChange={(e) => handleDppChange(e.target.value)} />
            <span style={{ fontSize: 11, color: '#64748b', fontWeight: 400 }}>{formatRupiah(form.dpp)}</span>
          </label>
          <label className="form-field">
            <span>PPN 11% (Rp) <span style={{ color: '#dc2626' }}>*</span></span>
            <input type="number" value={form.ppn} onChange={(e) => handlePpnChange(e.target.value)} />
            <span style={{ fontSize: 11, color: '#64748b', fontWeight: 400 }}>{formatRupiah(form.ppn)}</span>
          </label>
          <label className="form-field full">
            <span>Nilai SPK Total (DPP + PPN) (Rp) <span style={{ color: '#dc2626' }}>*</span></span>
            <input type="number" value={form.nilaiSpk} onChange={(e) => handleNilaiChange(e.target.value)} />
            <span style={{ fontSize: 11.5, color: '#0284c7', fontWeight: 600 }}>
              Rincian: {formatRupiah(form.dpp)} (DPP) + {formatRupiah(form.ppn)} (PPN) = {formatRupiah(form.nilaiSpk)}
            </span>
          </label>
          <label className="form-field">
            <span>Mitra / Vendor <span style={{ color: '#dc2626' }}>*</span></span>
            <input value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} />
          </label>
          <label className="form-field">
            <span>Progres Lakdan <span style={{ color: '#dc2626' }}>*</span></span>
            <select value={form.progresLakdan} onChange={(e) => setForm({ ...form, progresLakdan: e.target.value })}>
              <option value="SELESAI SPK">SELESAI SPK</option>
              <option value="PROSES SPK">PROSES SPK</option>
              <option value="NOTA DINAS">NOTA DINAS</option>
            </select>
          </label>
          <label className="form-field">
            <span>Tanggal Mulai <span style={{ color: '#dc2626' }}>*</span></span>
            <input type="date" value={form.mulai} onChange={(e) => setForm({ ...form, mulai: e.target.value })} />
          </label>
          <label className="form-field">
            <span>Tanggal Berakhir <span style={{ color: '#dc2626' }}>*</span></span>
            <input type="date" value={form.berakhir} onChange={(e) => setForm({ ...form, berakhir: e.target.value })} />
          </label>
          <label className="form-field full">
            <span>Upload Soft File SPK (PDF) <span style={{ color: '#dc2626' }}>*</span></span>
            <input type="file" accept=".pdf,application/pdf" onChange={(e) => setPdfFile(e.target.files?.[0] || null)} />
          </label>
          <label className="form-field">
            <span>Keterangan <span style={{ color: '#dc2626' }}>*</span></span>
            <input value={form.keterangan} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} />
          </label>
          <label className="form-field">
            <span>Catatan Tambahan <span style={{ color: '#dc2626' }}>*</span></span>
            <input value={form.catatan} onChange={(e) => setForm({ ...form, catatan: e.target.value })} />
          </label>
          <div className="form-field full" style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>Batal</button>
            <button type="submit" className="btn btn-primary">Simpan Data</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SpkDetailModal({ item, onClose, onOpenPdf, onDownloadPdf }) {
  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 680 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0 }}>Detail &amp; Preview SPK</h3>
              <StatusBadge status={item.status} />
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#0284c7', marginTop: 4 }}>{item.nomorSpk}</div>
          </div>
          <button className="btn btn-sm btn-outline" onClick={onClose}><X size={15} /></button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 13, background: '#f8fafc', padding: 14, borderRadius: 10, border: '1px solid #e2e8f0' }}>
          <div style={{ gridColumn: '1 / -1' }}>
            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Uraian Pekerjaan</div>
            <div style={{ fontWeight: 600, marginTop: 2 }}>{item.uraian || '-'}</div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Kode &amp; Nama Anggaran</div>
            <div style={{ fontWeight: 600, marginTop: 2 }}>{item.kodeAnggaran || '-'} ({item.jenisAnggaran || 'AO'})</div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Unit Layanan (UL)</div>
            <div style={{ fontWeight: 600, marginTop: 2 }}>{item.ul || '-'}</div>
          </div>
          {(item.noAmandemen || item.perihalAmandemen) && (
            <>
              <div>
                <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>No Amandemen</div>
                <div style={{ fontWeight: 600, marginTop: 2 }}>{item.noAmandemen || '-'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Perihal Amandemen</div>
                <div style={{ fontWeight: 600, marginTop: 2 }}>{item.perihalAmandemen || '-'}</div>
              </div>
            </>
          )}
          <div>
            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Mitra / Vendor</div>
            <div style={{ fontWeight: 600, marginTop: 2 }}>{item.vendor || '-'}</div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Masa Berlaku</div>
            <div style={{ fontWeight: 600, marginTop: 2 }}>{formatTanggal(item.mulai)} s/d {formatTanggal(item.berakhir)}</div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>DPP</div>
            <div style={{ fontWeight: 600, marginTop: 2 }}>{formatRupiah(item.dppVal)}</div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>PPN 11%</div>
            <div style={{ fontWeight: 600, marginTop: 2 }}>{formatRupiah(item.ppnVal)}</div>
          </div>
          <div style={{ gridColumn: '1 / -1', borderTop: '1px dashed #cbd5e1', paddingTop: 8 }}>
            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Nilai SPK Total (DPP + PPN)</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>{formatRupiah(item.nilaiSpk)}</div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Progres Lakdan</div>
            <div style={{ fontWeight: 600, marginTop: 2 }}>{item.progresLakdan || '-'}</div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Keterangan / Catatan</div>
            <div style={{ fontWeight: 600, marginTop: 2 }}>{item.keterangan || '-'} {item.catatan ? `• ${item.catatan}` : ''}</div>
          </div>
        </div>

        {/* Info Soft File PDF */}
        <div style={{ marginTop: 14, padding: 12, borderRadius: 10, border: '1px solid #cbd5e1', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>Dokumen Soft File SPK (PDF)</div>
            {getSafeFileUrl(item) ? (
              <div style={{ fontSize: 12, color: '#059669', marginTop: 2 }}>
                ✓ {getSafeFileName(item)} (Tersedia di Supabase Storage)
              </div>
            ) : (
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                Soft file PDF belum diunggah untuk SPK ini.
              </div>
            )}
          </div>
          {getSafeFileUrl(item) && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-sm btn-primary" onClick={onOpenPdf}>
                <Eye size={13} /> Buka Pratinjau PDF
              </button>
              <button className="btn btn-sm btn-emerald" onClick={onDownloadPdf}>
                <Download size={13} /> Download PDF
              </button>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
          <button className="btn btn-outline" onClick={onClose}>Tutup</button>
        </div>
      </div>
    </div>
  );
}

function PrkBudgetModal({ prkBudgets, onClose, onSave }) {
  const [values, setValues] = useState({ ...prkBudgets });

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = {};
    KODE_ANGGARAN_LIST.forEach((k) => {
      cleaned[k.kode] = Number(values[k.kode]) || 0;
    });
    onSave(cleaned);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 560 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>Atur Pagu Awal per Kode Anggaran</h3>
          <button className="btn btn-sm btn-outline" onClick={onClose}><X size={15} /></button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ maxHeight: '55vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingRight: 4 }}>
            {KODE_ANGGARAN_LIST.map((k) => (
              <label key={k.kode} className="form-field" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ flex: 1, fontSize: 12.5 }}>{k.nama}</span>
                <input
                  type="number"
                  style={{ width: 180 }}
                  value={values[k.kode] ?? 0}
                  onChange={(e) => setValues({ ...values, [k.kode]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>Batal</button>
            <button type="submit" className="btn btn-primary">Simpan Pagu Kode</button>
          </div>
        </form>
      </div>
    </div>
  );
}
