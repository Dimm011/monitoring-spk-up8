import React, { useState } from 'react';
import { KeyRound, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { loginWithEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!email.trim() || !password) {
      setErrorMsg('Email dan password wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      await loginWithEmail(email.trim(), password);
    } catch (err) {
      setErrorMsg(err.message || 'Gagal masuk. Periksa kembali email dan password Anda.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="login-wrapper">
        {/* Panel Kiri: Branding PLN UP 8 */}
        <div className="login-left">
          <div>
            <img
              src="/pln-logo.png"
              alt="PLN Electricity Services"
              style={{ width: 195, height: 'auto', objectFit: 'contain', marginBottom: 20 }}
            />
            <h2 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 800, lineHeight: 1.25 }}>
              Contract &amp; Budget Monitoring System
            </h2>
            <p style={{ margin: 0, fontSize: 13.5, color: '#bae6fd', lineHeight: 1.5 }}>
              Aplikasi Monitoring Kontrak SPK, Pengelolaan Dokumen Digital (PDF), dan Penyerapan Anggaran AO &amp; AI — <strong>PLN Services (AO-AI PLN Electricity) UP 8 SUMBAGUT</strong>.
            </p>
          </div>

          <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: 14, fontSize: 12.5 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 8, color: '#facc15' }}>
              <ShieldCheck size={16} /> Fitur &amp; Kontrol Akses
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, color: '#e2e8f0', lineHeight: 1.6 }}>
              <li>Autentikasi terintegrasi Supabase Auth</li>
              <li>Hak akses otomatis berdasarkan role di tabel profiles</li>
              <li>Peringatan otomatis masa kontrak H-30 &amp; Kritis H-7</li>
              <li>Monitoring penyerapan Anggaran Operasi (AO) &amp; Investasi (AI)</li>
            </ul>
          </div>
        </div>

        {/* Panel Kanan: Form Login Supabase Auth */}
        <div className="login-right" style={{ justifyContent: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: '#0f172a' }}>Masuk ke Aplikasi</h3>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#64748b' }}>
              Gunakan akun Email dan Password yang terdaftar di sistem PLN UP 8.
            </p>
          </div>

          {errorMsg && (
            <div style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fca5a5', padding: '10px 12px', borderRadius: 8, fontSize: 12.5, fontWeight: 600 }}>
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label className="form-field">
              Email
              <input
                type="email"
                required
                placeholder="nama@pln.co.id"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>

            <label className="form-field">
              Password
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Masukkan password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ width: '100%', paddingRight: 38 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  title={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  style={{
                    position: 'absolute',
                    right: 10,
                    background: 'transparent',
                    border: 'none',
                    padding: 4,
                    cursor: 'pointer',
                    color: '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary"
              style={{ justifyContent: 'center', padding: '11px 14px', fontSize: 14, marginTop: 4 }}
            >
              <KeyRound size={15} /> {submitting ? 'Memeriksa akun...' : 'Log in'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}