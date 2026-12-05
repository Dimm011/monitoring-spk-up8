import React, { createContext, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

export const ROLES = {
  ADMIN_UP8: {
    key: 'ADMIN_UP8',
    label: 'Admin UP 8',
    badgeColor: '#0284c7',
    description: 'Akses penuh seluruh menu, tambah, edit, hapus, upload, download, dan pengaturan.',
    permissions: {
      canCreate: true,
      canEdit: true,
      canDelete: true,
      canUpload: true,
      canDownload: true,
      canEditBudget: true,
      canImportReset: true,
      canSettings: true,
    },
  },
  MANAJEMEN: {
    key: 'MANAJEMEN',
    label: 'Manajemen',
    badgeColor: '#7c3aed',
    description: 'Akses melihat dashboard, grafik, dan laporan (Read-Only).',
    permissions: {
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canUpload: false,
      canDownload: true,
      canEditBudget: false,
      canImportReset: false,
      canSettings: false,
    },
  },
  TL_OPERASI: {
    key: 'TL_OPERASI',
    label: 'TL Har dan Ops',
    badgeColor: '#059669',
    description: 'Pantau kontrak, alert masa berlaku, dan realisasi anggaran AO/AI.',
    permissions: {
      canCreate: false,
      canEdit: true,
      canDelete: false,
      canUpload: true,
      canDownload: true,
      canEditBudget: false,
      canImportReset: false,
      canSettings: false,
    },
  },
  VIEWER: {
    key: 'VIEWER',
    label: 'Viewer',
    badgeColor: '#475569',
    description: 'Hanya melihat dashboard/data dan download dokumen digital.',
    permissions: {
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canUpload: false,
      canDownload: true,
      canEditBudget: false,
      canImportReset: false,
      canSettings: false,
    },
  },
};

function findRoleByLabel(roleValue) {
  const normalized = (roleValue || '').trim().toLowerCase();
  return (
    Object.values(ROLES).find(
      (r) => r.label.toLowerCase() === normalized || r.key.toLowerCase() === normalized
    ) || null
  );
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  const loadProfileForAuthUser = async (authUser) => {
    if (!authUser || !supabase) {
      setUser(null);
      return null;
    }

    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (error) {
      await supabase.auth.signOut();
      setUser(null);
      throw new Error(`Error query profiles (user.id: ${authUser.id}): ${error.message}`);
    }

    if (!profile) {
      await supabase.auth.signOut();
      setUser(null);
      throw new Error(
        `Data profiles tidak ditemukan untuk user.id: ${authUser.id}. Pastikan kolom id di tabel profiles sesuai UUID ini dan RLS policy SELECT aktif.`
      );
    }

    if (!profile.role) {
      await supabase.auth.signOut();
      setUser(null);
      throw new Error(`Kolom role kosong pada tabel profiles untuk user.id: ${authUser.id}.`);
    }

    const matchedRole = findRoleByLabel(profile.role);
    if (!matchedRole) {
      await supabase.auth.signOut();
      setUser(null);
      throw new Error(`Role "${profile.role}" tidak dikenali oleh sistem.`);
    }

    const sessionUser = {
      id: authUser.id,
      email: authUser.email,
      username: profile.full_name || profile.username || authUser.email,
      roleKey: matchedRole.key,
      roleLabel: matchedRole.label,
    };
    setUser(sessionUser);
    return sessionUser;
  };

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoadingAuth(false);
      return undefined;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      if (data?.session?.user) {
        try {
          await loadProfileForAuthUser(data.session.user);
        } catch {
          setUser(null);
        }
      }
      if (mounted) setLoadingAuth(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        try {
          await loadProfileForAuthUser(session.user);
        } catch {
          setUser(null);
        }
      } else {
        setUser(null);
      }
    });

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, []);

  const loginWithEmail = async (email, password) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase belum dikonfigurasi di .env.local.');
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      throw new Error(error.message === 'Invalid login credentials' ? 'Email atau password salah.' : error.message);
    }
    return loadProfileForAuthUser(data.user);
  };

  const logout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
  };

  const currentRole = user ? ROLES[user.roleKey] || ROLES.VIEWER : null;
  const permissions = currentRole ? currentRole.permissions : {};

  return (
    <AuthContext.Provider value={{ user, currentRole, permissions, loadingAuth, loginWithEmail, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider');
  return ctx;
}
