-- ============================================================================
-- SCHEMA SUPABASE REAL-TIME: MONITORING SPK & ANGGARAN PLN UP 8 SUMBAGUT
-- Jalankan script ini di SQL Editor Dashboard Supabase Anda
-- ============================================================================

-- 1. Tabel Profiles (Manajemen Role User)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  full_name TEXT,
  role TEXT NOT NULL CHECK (role IN ('Admin UP 8', 'Manajemen', 'TL Har dan Ops', 'Viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Tabel Anggaran (Pagu Awal per Kode Anggaran)
CREATE TABLE IF NOT EXISTS public.anggaran (
  kode TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  jenis TEXT NOT NULL DEFAULT 'AO' CHECK (jenis IN ('AO', 'AI')),
  pagu_awal BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Tabel SPK (Data Kontrak Real-time)
CREATE TABLE IF NOT EXISTS public.spk (
  id TEXT PRIMARY KEY,
  no INTEGER NOT NULL DEFAULT 1,
  ul TEXT DEFAULT '',
  kode_anggaran TEXT NOT NULL,
  jenis_anggaran TEXT NOT NULL DEFAULT 'AO' CHECK (jenis_anggaran IN ('AO', 'AI')),
  uraian TEXT NOT NULL,
  vendor TEXT DEFAULT '',
  nomor_spk TEXT NOT NULL,
  dpp BIGINT NOT NULL DEFAULT 0,
  ppn BIGINT NOT NULL DEFAULT 0,
  nilai_spk BIGINT NOT NULL DEFAULT 0,
  mulai DATE,
  berakhir DATE,
  progres_lakdan TEXT DEFAULT 'SELESAI SPK',
  keterangan TEXT DEFAULT 'SUDAH INPUT HOME',
  catatan TEXT DEFAULT '',
  file TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- DATA AWAL (SEED)
-- ============================================================================

INSERT INTO public.profiles (username, full_name, role) VALUES
  ('admin_up8', 'Admin UP 8 Sumbagut', 'Admin UP 8'),
  ('manajemen', 'Manajemen UP 8', 'Manajemen'),
  ('tl_har_ops', 'TL Har dan Ops', 'TL Har dan Ops'),
  ('viewer', 'Viewer UP 8', 'Viewer')
ON CONFLICT (username) DO NOTHING;

INSERT INTO public.anggaran (kode, nama, jenis, pagu_awal) VALUES
  ('1000', 'BTKL', 'AO', 1000000000),
  ('2001', 'ALKER (Alat Kerja)', 'AO', 5000000000),
  ('2002', 'MATERIAL', 'AO', 1000000000),
  ('3000', 'KENDARAAN (BBM & Sewa)', 'AO', 6000000000),
  ('4000', 'PEMELIHARAAN', 'AO', 1000000000),
  ('6001', 'HONORARIUM', 'AO', 500000000),
  ('6002', 'PERJALANAN DINAS', 'AO', 500000000),
  ('6003', 'PEMELIHARAAN DAN PENUNJANG', 'AO', 500000000),
  ('6004', 'BAHAN MAKANAN KONSUMSI', 'AO', 500000000),
  ('6005', 'ASURANSI', 'AO', 500000000),
  ('7000', 'SUBKON (Subkontraktor)', 'AO', 12000000000),
  ('8000', 'DENDA', 'AO', 500000000),
  ('9000', 'BPP AFILIASI LAINNYA', 'AO', 500000000),
  ('9009', 'BIAYA PENGELOLAAN TENAGA KERJA', 'AO', 500000000)
ON CONFLICT (kode) DO NOTHING;

INSERT INTO public.spk (id, no, ul, kode_anggaran, jenis_anggaran, uraian, vendor, nomor_spk, dpp, ppn, nilai_spk, mulai, berakhir, progres_lakdan, keterangan, catatan) VALUES
  ('UP8-001', 1, 'UL Lubuk Pakam', '3000 - KENDARAAN', 'AO', 'PENGADAAN SEWA CRANE UNIT LAYANAN LUBUK PAKAM ULP LUBUK PAKAM, TANJUNG MORAWA, SEI RAMPAH, PERBAUNGAN, GALANG DAN DOLOK MASIHUL TAHAP 3 TAHUN 2026', 'PT SINAR ARGA MANDIRI', '001.SPK/HKM.02.01/ES090000/2026', 268800000, 29568000, 298368000, '2026-08-20', '2026-10-31', 'SELESAI SPK', 'SUDAH INPUT HOME', ''),
  ('UP8-002', 2, 'UL Lubuk Pakam', '7000 - SUBKON', 'AO', 'PENGADAAN PEKERJAAN ROW YANTEK UNIT LAYANAN LUBUK PAKAM ULP DOLOK MASIHUL TAHAP 3 TAHUN 2026', 'PT. ITA BANGUN PERSADA', '002.SPK/HKM.02.01/ES090000/2026', 264888080, 29137689, 294025769, '2026-08-20', '2026-10-31', 'SELESAI SPK', 'SUDAH INPUT HOME', ''),
  ('UP8-005', 5, 'UL Bukit Barisan', '7000 - SUBKON', 'AO', 'PENGADAAN PEKERJAAN PERINTISAN YANTEK UP3 BUKIT BARISAN ULP BERASTAGI TAHAP 2 2026', 'PT AGUNG CAKRA NUSANTARA', '005.SPK/HKM.02.01/ES090000/2026', 269476825, 29642451, 299119276, '2026-08-20', '2027-01-31', 'SELESAI SPK', 'SUDAH INPUT HOME', ''),
  ('UP8-071', 71, 'UP2D Sumut', '7000 - SUBKON', 'AO', 'PELAKSANAAN PENGADAAN PEKERJAAN MANAGE SERVICE UP2D SUMUT BIDANG FASOP TAHAP 5 TAHUN 2026', 'PT.RAZZA PRIMA TRAFO', '071.SPK/HKM.02.01/ES090000/2026', 269641958, 29660615, 299302573, '2026-11-12', '2026-12-22', 'SELESAI SPK', 'SUDAH INPUT HOME', '')
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- AKTIFKAN REALTIME PADA TABEL SPK & ANGGARAN
-- ============================================================================
ALTER PUBLICATION supabase_realtime ADD TABLE public.spk;
ALTER PUBLICATION supabase_realtime ADD TABLE public.anggaran;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anggaran ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spk ENABLE ROW LEVEL SECURITY;

-- Policy agar data dapat dibaca dan diubah oleh aplikasi (anon / authenticated)
CREATE POLICY "Allow full read profiles" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Allow full write profiles" ON public.profiles FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow full read anggaran" ON public.anggaran FOR SELECT USING (true);
CREATE POLICY "Allow full write anggaran" ON public.anggaran FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow full read spk" ON public.spk FOR SELECT USING (true);
CREATE POLICY "Allow full write spk" ON public.spk FOR ALL USING (true) WITH CHECK (true);
