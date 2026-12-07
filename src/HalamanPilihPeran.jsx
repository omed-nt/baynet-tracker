import React, { useState } from "react";
import { supabase } from "./supabaseClient";
import {
  User,
  Lock,
  Wrench,
  Radio,
  AlertCircle,
  CheckCircle2,
  UserPlus,
  KeyRound,
  ArrowLeft,
  ShieldCheck,
} from "lucide-react";

export default function HalamanPilihPeran({ onLoginBerhasil }) {
  // Mode tampilan: 'login' | 'daftar' | 'lupa'
  const [modeForm, setModeForm] = useState("login");

  // State Form Login
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  // State Form Daftar Akun Baru
  const [regNama, setRegNama] = useState("");
  const [regUsername, setRegUsername] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regRole, setRegRole] = useState("teknisi"); // 'teknisi' | 'operator'
  const [regDivisi, setRegDivisi] = useState("Teknisi Lapangan • BAYNET Purwakarta");
  const [kodeOperator, setKodeOperator] = useState("");

  // State Form Lupa Password
  const [resetUsername, setResetUsername] = useState("");
  const [resetNama, setResetNama] = useState("");
  const [resetPasswordBaru, setResetPasswordBaru] = useState("");

  const [sedangProses, setSedangProses] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [suksesMsg, setSuksesMsg] = useState("");

  const KODE_OTORISASI_OPERATOR = "baynet88";

  const resetNotifikasi = () => {
    setErrorMsg("");
    setSuksesMsg("");
  };

  // ==================== 1. PROSES LOGIN ====================
  const handleLogin = async (e) => {
    e.preventDefault();
    resetNotifikasi();

    const userClean = username.trim().toLowerCase();
    if (!userClean || !password.trim()) {
      setErrorMsg("Username dan Password wajib diisi.");
      return;
    }

    setSedangProses(true);
    const { data, error } = await supabase
      .from("akun_pengguna")
      .select("*")
      .eq("username", userClean)
      .maybeSingle();

    setSedangProses(false);

    if (error) {
      setErrorMsg(`Gagal terhubung ke database: ${error.message}`);
      return;
    }

    if (!data || data.password !== password) {
      setErrorMsg("Username atau Password salah. Silakan periksa kembali.");
      return;
    }

    const sesiAkun = {
      id: data.id,
      username: data.username,
      role: data.role,
      nama: data.nama_lengkap,
      divisi:
        data.role === "operator"
          ? "NOC / Operator Monitoring • BAYNET Purwakarta"
          : data.divisi || "Teknisi Lapangan",
      loginAt: new Date().toISOString(),
    };

    const profilLama = (() => {
      try {
        return JSON.parse(localStorage.getItem("baynet_profil") || "{}");
      } catch {
        return {};
      }
    })();

    localStorage.setItem(
      "baynet_profil",
      JSON.stringify({
        ...profilLama,
        nama: sesiAkun.nama,
        peran: sesiAkun.divisi,
        targetHarianKm: profilLama?.targetHarianKm || 10,
        targetMingguanKm: profilLama?.targetMingguanKm || 50,
      })
    );

    onLoginBerhasil(sesiAkun);
  };

  // ==================== 2. PROSES DAFTAR AKUN BARU ====================
  const handleDaftar = async (e) => {
    e.preventDefault();
    resetNotifikasi();

    const userClean = regUsername.trim().toLowerCase().replace(/\s+/g, "");
    if (!regNama.trim() || !userClean || !regPassword.trim()) {
      setErrorMsg("Nama Lengkap, Username, dan Password wajib diisi.");
      return;
    }

    if (regPassword.length < 4) {
      setErrorMsg("Password minimal 4 karakter.");
      return;
    }

    if (regRole === "operator" && kodeOperator.trim() !== KODE_OTORISASI_OPERATOR) {
      setErrorMsg("Kode Otorisasi Operator salah! Hubungi admin NOC BAYNET.");
      return;
    }

    setSedangProses(true);

    // Cek apakah username sudah dipakai
    const { data: sudahAda } = await supabase
      .from("akun_pengguna")
      .select("id")
      .eq("username", userClean)
      .maybeSingle();

    if (sudahAda) {
      setSedangProses(false);
      setErrorMsg(`Username "${userClean}" sudah terdaftar. Gunakan username lain.`);
      return;
    }

    const idBaru = "BYN-" + Math.random().toString(36).substring(2, 8).toUpperCase();
    const divisiFinal =
      regRole === "operator"
        ? "NOC / Operator Monitoring • BAYNET Purwakarta"
        : regDivisi.trim() || "Teknisi Lapangan • BAYNET Purwakarta";

    const { error: insertErr } = await supabase.from("akun_pengguna").insert({
      id: idBaru,
      username: userClean,
      password: regPassword,
      nama_lengkap: regNama.trim(),
      role: regRole,
      divisi: divisiFinal,
    });

    setSedangProses(false);

    if (insertErr) {
      setErrorMsg(`Gagal membuat akun: ${insertErr.message}`);
      return;
    }

    setSuksesMsg(`Akun "${userClean}" berhasil dibuat! Silakan masuk.`);
    setUsername(userClean);
    setPassword("");
    setRegNama("");
    setRegUsername("");
    setRegPassword("");
    setKodeOperator("");
    setModeForm("login");
  };

  // ==================== 3. PROSES LUPA PASSWORD ====================
  const handleResetPassword = async (e) => {
    e.preventDefault();
    resetNotifikasi();

    const userClean = resetUsername.trim().toLowerCase();
    if (!userClean || !resetNama.trim() || !resetPasswordBaru.trim()) {
      setErrorMsg("Isi Username, Nama Lengkap terdaftar, dan Password Baru.");
      return;
    }

    setSedangProses(true);
    const { data: akun } = await supabase
      .from("akun_pengguna")
      .select("*")
      .eq("username", userClean)
      .maybeSingle();

    if (!akun || akun.nama_lengkap.toLowerCase() !== resetNama.trim().toLowerCase()) {
      setSedangProses(false);
      setErrorMsg("Username dan Nama Lengkap tidak cocok dengan data terdaftar.");
      return;
    }

    const { error: updErr } = await supabase
      .from("akun_pengguna")
      .update({ password: resetPasswordBaru })
      .eq("id", akun.id);

    setSedangProses(false);

    if (updErr) {
      setErrorMsg(`Gagal memperbarui password: ${updErr.message}`);
      return;
    }

    setSuksesMsg("Password berhasil diperbarui! Silakan login dengan password baru.");
    setUsername(userClean);
    setPassword("");
    setResetUsername("");
    setResetNama("");
    setResetPasswordBaru("");
    setModeForm("login");
  };

  return (
    <div
      translate="no"
      className="flex min-h-screen w-full flex-col items-center justify-center bg-[#071012] p-4 text-white font-sans"
    >
      {/* HEADER BRANDING BAYNET DENGAN LOGO ASLI */}
      <div className="mb-6 flex flex-col items-center text-center">
        <div className="mb-3 h-24 w-24 overflow-hidden rounded-full border-2 border-rose-500/80 bg-white p-1 shadow-xl shadow-rose-500/20">
          <img
            src="/logo-baynet.jpg"
            alt="Logo BAYNET"
            className="h-full w-full rounded-full object-contain"
          />
        </div>
        <h1 className="text-xl font-black tracking-wider text-white">BAYNET</h1>
        <p className="text-[10px] font-bold tracking-widest text-rose-400">
          PT. BAYU MULTIMEDIA TELEKOMUNIKASI
        </p>
        <p className="mt-2 text-xs font-semibold text-teal-200/80">
          GPS Telemetry & Fleet Tracker System V.3.0
        </p>
      </div>
      {/* KOTAK FORM UTAMA */}
      <div className="w-full max-w-sm rounded-2xl border border-teal-800/60 bg-[#0D1B1E] p-6 shadow-2xl">
        {/* ==================== FORM 1: LOGIN SYSTEM ==================== */}
        {modeForm === "login" && (
          <form onSubmit={handleLogin} className="space-y-4">
            <h2 className="text-center text-sm font-bold tracking-wide text-slate-200">
              Login System
            </h2>

            {suksesMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/50 p-3 text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{suksesMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Input Username */}
            <div className="relative">
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username"
                autoComplete="username"
                className="w-full rounded-xl border border-teal-800/70 bg-[#15282D] py-3 pr-10 pl-3.5 text-sm text-white placeholder-slate-400 focus:border-[#5EEAD4] focus:outline-none"
              />
              <User className="pointer-events-none absolute top-3.5 right-3.5 h-4 w-4 text-slate-400" />
            </div>

            {/* Input Password */}
            <div className="relative">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                autoComplete="current-password"
                className="w-full rounded-xl border border-teal-800/70 bg-[#15282D] py-3 pr-10 pl-3.5 text-sm text-white placeholder-slate-400 focus:border-[#5EEAD4] focus:outline-none"
              />
              <Lock className="pointer-events-none absolute top-3.5 right-3.5 h-4 w-4 text-slate-400" />
            </div>

            {/* Tombol Masuk */}
            <button
              type="submit"
              disabled={sedangProses}
              className="w-full rounded-xl bg-amber-400 py-3 text-sm font-extrabold text-[#0D1B1E] shadow-lg shadow-amber-400/20 transition hover:bg-amber-300 active:scale-[0.99] disabled:opacity-50"
            >
              {sedangProses ? "Memeriksa Akun..." : "Masuk"}
            </button>

            {/* Tombol Buat Akun Baru */}
            <button
              type="button"
              onClick={() => {
                resetNotifikasi();
                setModeForm("daftar");
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#5EEAD4] py-2.5 text-sm font-extrabold text-[#0D1B1E] transition hover:brightness-110 active:scale-[0.99]"
            >
              <UserPlus className="h-4 w-4" />
              <span>Buat Akun Baru</span>
            </button>

            {/* Tombol Lupa Password */}
            <button
              type="button"
              onClick={() => {
                resetNotifikasi();
                setModeForm("lupa");
              }}
              className="w-full rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white transition hover:bg-blue-500 active:scale-[0.99]"
            >
              Lupa Password
            </button>
          </form>
        )}

        {/* ==================== FORM 2: BUAT AKUN BARU ==================== */}
        {modeForm === "daftar" && (
          <form onSubmit={handleDaftar} className="space-y-3.5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  resetNotifikasi();
                  setModeForm("login");
                }}
                className="flex items-center gap-1 text-xs font-semibold text-[#5EEAD4] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Kembali</span>
              </button>
              <h2 className="text-sm font-bold text-white">Daftar Akun Baru</h2>
            </div>

            {errorMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 p-2.5 text-xs text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Pilih Peran Akun */}
            <div>
              <label className="mb-1.5 block text-[11px] font-bold tracking-wider text-teal-200/80">
                DAFTAR SEBAGAI
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRegRole("teknisi")}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold transition-all ${
                    regRole === "teknisi"
                      ? "border-[#5EEAD4] bg-[#15282D] text-[#5EEAD4]"
                      : "border-teal-900/60 bg-[#0A1518] text-slate-400"
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>Teknisi</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRegRole("operator")}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold transition-all ${
                    regRole === "operator"
                      ? "border-[#5EEAD4] bg-[#15282D] text-[#5EEAD4]"
                      : "border-teal-900/60 bg-[#0A1518] text-slate-400"
                  }`}
                >
                  <Radio className="h-3.5 w-3.5" />
                  <span>Operator</span>
                </button>
              </div>
            </div>

            <div>
              <input
                type="text"
                value={regNama}
                onChange={(e) => setRegNama(e.target.value)}
                placeholder="Nama Lengkap (Contoh: Omed)"
                className="w-full rounded-xl border border-teal-800/70 bg-[#15282D] px-3.5 py-2.5 text-sm text-white placeholder-slate-400 focus:border-[#5EEAD4] focus:outline-none"
              />
            </div>

            {regRole === "teknisi" && (
              <div>
                <input
                  type="text"
                  value={regDivisi}
                  onChange={(e) => setRegDivisi(e.target.value)}
                  placeholder="Divisi / Wilayah (Contoh: Teknisi FTTH)"
                  className="w-full rounded-xl border border-teal-800/70 bg-[#15282D] px-3.5 py-2.5 text-sm text-white placeholder-slate-400 focus:border-[#5EEAD4] focus:outline-none"
                />
              </div>
            )}

            <div>
              <input
                type="text"
                value={regUsername}
                onChange={(e) => setRegUsername(e.target.value)}
                placeholder="Buat Username (tanpa spasi)"
                className="w-full rounded-xl border border-teal-800/70 bg-[#15282D] px-3.5 py-2.5 text-sm text-white placeholder-slate-400 focus:border-[#5EEAD4] focus:outline-none"
              />
            </div>

            <div>
              <input
                type="password"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Buat Password"
                className="w-full rounded-xl border border-teal-800/70 bg-[#15282D] px-3.5 py-2.5 text-sm text-white placeholder-slate-400 focus:border-[#5EEAD4] focus:outline-none"
              />
            </div>

            {/* Kode Otorisasi khusus jika mendaftar sebagai Operator */}
            {regRole === "operator" && (
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Kode Otorisasi Operator</span>
                </label>
                <input
                  type="password"
                  value={kodeOperator}
                  onChange={(e) => setKodeOperator(e.target.value)}
                  placeholder="Masukkan kode otorisasi"
                  className="w-full rounded-xl border border-amber-500/50 bg-[#15282D] px-3.5 py-2.5 text-sm text-white placeholder-slate-400 focus:border-amber-400 focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={sedangProses}
              className="w-full rounded-xl bg-[#5EEAD4] py-3 text-sm font-extrabold text-[#0D1B1E] shadow-lg transition hover:brightness-110 disabled:opacity-50"
            >
              {sedangProses ? "Menyimpan Akun..." : "Simpan & Buat Akun"}
            </button>
          </form>
        )}

        {/* ==================== FORM 3: LUPA PASSWORD ==================== */}
        {modeForm === "lupa" && (
          <form onSubmit={handleResetPassword} className="space-y-3.5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  resetNotifikasi();
                  setModeForm("login");
                }}
                className="flex items-center gap-1 text-xs font-semibold text-[#5EEAD4] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Kembali</span>
              </button>
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-white">
                <KeyRound className="h-4 w-4 text-blue-400" />
                <span>Reset Password</span>
              </h2>
            </div>

            {errorMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 p-2.5 text-xs text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <input
              type="text"
              value={resetUsername}
              onChange={(e) => setResetUsername(e.target.value)}
              placeholder="Username Terdaftar"
              className="w-full rounded-xl border border-teal-800/70 bg-[#15282D] px-3.5 py-2.5 text-sm text-white placeholder-slate-400 focus:border-[#5EEAD4] focus:outline-none"
            />

            <input
              type="text"
              value={resetNama}
              onChange={(e) => setResetNama(e.target.value)}
              placeholder="Nama Lengkap Terdaftar"
              className="w-full rounded-xl border border-teal-800/70 bg-[#15282D] px-3.5 py-2.5 text-sm text-white placeholder-slate-400 focus:border-[#5EEAD4] focus:outline-none"
            />

            <input
              type="password"
              value={resetPasswordBaru}
              onChange={(e) => setResetPasswordBaru(e.target.value)}
              placeholder="Password Baru"
              className="w-full rounded-xl border border-teal-800/70 bg-[#15282D] px-3.5 py-2.5 text-sm text-white placeholder-slate-400 focus:border-[#5EEAD4] focus:outline-none"
            />

            <button
              type="submit"
              disabled={sedangProses}
              className="w-full rounded-xl bg-blue-600 py-3 text-sm font-extrabold text-white shadow-lg transition hover:bg-blue-500 disabled:opacity-50"
            >
              {sedangProses ? "Memperbarui..." : "Simpan Password Baru"}
            </button>
          </form>
        )}
      </div>

      {/* FOOTER COPYRIGHT ALA GAMBAR 1 */}
      <p className="mt-6 text-center text-xs text-slate-400">
        Copyright © <span className="font-bold text-[#5EEAD4]">BAYNET Tracker</span> Created 2026
      </p>
    </div>
  );
}