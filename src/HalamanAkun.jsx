import React, { useState, useEffect } from "react";
import {
  User,
  Target,
  Bike,
  Footprints,
  Download,
  Trash2,
  CheckCircle2,
  Edit3,
  ShieldCheck,
  MapPin,
  AlertTriangle,
  Camera,
  LogOut,
} from "lucide-react";

export default function HalamanAkun({
  riwayatSesi = [],
  onResetRiwayat,
  onUbahModaDefault,
  onLogout,
}) {
  // State Profil (Tersimpan otomatis di localStorage)
  const [profil, setProfil] = useState(() => {
    const tersimpan = localStorage.getItem("baynet_profil");
    return tersimpan
      ? JSON.parse(tersimpan)
      : {
          nama: "Muhamad Ramdan",
          peran: "Teknisi Jaringan • BAYNET Purwakarta",
          modaFavorit: "Pesepeda Motor",
          targetHarianKm: 10,
          targetMingguanKm: 50,
        };
  });

  const [sedangEdit, setSedangEdit] = useState(false);
  const [notifikasi, setNotifikasi] = useState("");
  const [konfirmasiReset, setKonfirmasiReset] = useState(false);

  // Auto-save profil setiap kali ada perubahan
  useEffect(() => {
    localStorage.setItem("baynet_profil", JSON.stringify(profil));
  }, [profil]);

  const tampilkanPesan = (teks) => {
    setNotifikasi(teks);
    setTimeout(() => setNotifikasi(""), 3000);
  };
const handleGantiFoto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setProfil((prev) => ({ ...prev, fotoProfil: reader.result }));
      tampilkanPesan("Foto profil berhasil diperbarui!");
    };
    reader.readAsDataURL(file);
  };
// Hitung total statistik sepanjang waktu dari riwayat
const daftarSesi = Array.isArray(riwayatSesi) ? riwayatSesi : [];
const totalJarakSemua = daftarSesi.reduce(
  (acc, item) => acc + (Number(item.jarakKm || item.distanceKm) || 0),
  0
);
const totalSesi = daftarSesi.length;
  // Ekspor data riwayat & profil ke file JSON
  const handleEksporData = () => {
    const dataBackup = {
      aplikasi: "BAYNET TRACKER",
      tanggalEkspor: new Date().toISOString(),
      profil,
      riwayatSesi,
    };
    const blob = new Blob([JSON.stringify(dataBackup, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `baynet-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    tampilkanPesan("File backup JSON berhasil diunduh!");
  };

  // Eksekusi reset riwayat
  const handleKonfirmasiReset = () => {
    if (onResetRiwayat) onResetRiwayat();
    localStorage.removeItem("baynet_riwayat");
    setKonfirmasiReset(false);
    tampilkanPesan("Seluruh riwayat perjalanan telah dibersihkan.");
  };

  return (
    <div className="space-y-4 pb-24 text-slate-100">
      {/* NOTIFIKASI TOAST */}
      {notifikasi && (
        <div className="flex items-center gap-2 rounded-xl border border-[#5EEAD4]/50 bg-[#15282D] px-4 py-3 text-xs font-medium text-[#5EEAD4] shadow-lg">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notifikasi}</span>
        </div>
      )}

      {/* KARTU PROFIL UTAMA */}
      <div className="rounded-2xl border border-teal-800/50 bg-[#15282D] p-5 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <label className="group relative flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border border-[#5EEAD4]/40 bg-[#0D1B1E] text-[#5EEAD4]">
              {profil.fotoProfil ? (
                <img
                  src={profil.fotoProfil}
                  alt="Foto Profil"
                  className="h-full w-full object-cover"
                />
              ) : (
                <User className="h-7 w-7" />
              )}
              <div className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition-opacity group-hover:opacity-100">
                <Camera className="h-4 w-4 text-white" />
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={handleGantiFoto}
                className="hidden"
              />
            </label>
            <div>
              {sedangEdit ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={profil.nama}
                    onChange={(e) =>
                      setProfil({ ...profil, nama: e.target.value })
                    }
                    className="w-full rounded-lg border border-teal-700 bg-[#0D1B1E] px-2.5 py-1 text-sm font-bold text-white focus:border-[#5EEAD4] focus:outline-none"
                    placeholder="Nama Lengkap"
                  />
                  <input
                    type="text"
                    value={profil.peran}
                    onChange={(e) =>
                      setProfil({ ...profil, peran: e.target.value })
                    }
                    className="w-full rounded-lg border border-teal-700 bg-[#0D1B1E] px-2.5 py-1 text-xs text-slate-300 focus:border-[#5EEAD4] focus:outline-none"
                    placeholder="Divisi / Keterangan"
                  />
                </div>
              ) : (
                <>
                  <h2 className="text-base font-bold text-white">
                    {profil.nama}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">{profil.peran}</p>
                  <div className="mt-2 inline-flex items-center gap-1 rounded-full border border-teal-700/60 bg-[#0D1B1E] px-2.5 py-0.5 text-[11px] font-medium text-[#5EEAD4]">
                    <MapPin className="h-3 w-3" />
                    <span>Homebase: BAYNET Purwakarta</span>
                  </div>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (sedangEdit) tampilkanPesan("Profil berhasil disimpan!");
              setSedangEdit(!sedangEdit);
            }}
            className="flex items-center gap-1.5 rounded-xl border border-teal-700/60 bg-[#0D1B1E] px-3 py-1.5 text-xs font-semibold text-[#5EEAD4] hover:bg-teal-950/60 active:scale-95 transition-all"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>{sedangEdit ? "Simpan" : "Edit"}</span>
          </button>
        </div>

        {/* RINGKASAN STATISTIK SEPANJANG WAKTU */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-teal-800/40 pt-4">
          <div className="rounded-xl bg-[#0D1B1E]/80 p-3 border border-teal-900/50">
            <span className="text-[11px] uppercase tracking-wider text-slate-400">
              Total Jarak Tercatat
            </span>
            <p className="mt-1 text-xl font-extrabold text-white">
              {totalJarakSemua.toFixed(2).replace(".", ",")}{" "}
              <span className="text-xs font-semibold text-[#5EEAD4]">KM</span>
            </p>
          </div>
          <div className="rounded-xl bg-[#0D1B1E]/80 p-3 border border-teal-900/50">
            <span className="text-[11px] uppercase tracking-wider text-slate-400">
              Total Sesi Perjalanan
            </span>
            <p className="mt-1 text-xl font-extrabold text-white">
              {totalSesi}{" "}
              <span className="text-xs font-semibold text-[#5EEAD4]">Sesi</span>
            </p>
          </div>
        </div>
      </div>

      {/* PREFERENSI MODA AKTIVITAS UTAMA */}
      <div className="rounded-2xl border border-teal-800/50 bg-[#15282D] p-5 shadow-lg">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Moda Pelacakan Utama
        </h3>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {["Pelari", "Pesepeda Motor"].map((moda) => {
            const aktif = profil.modaFavorit === moda;
            return (
              <button
                key={moda}
                type="button"
                onClick={() => {
                  setProfil({ ...profil, modaFavorit: moda });
                  if (onUbahModaDefault) onUbahModaDefault(moda);
                  tampilkanPesan(`Moda utama diatur ke ${moda}`);
                }}
                className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-xs font-bold transition-all ${
                  aktif
                    ? "border-[#5EEAD4] bg-[#5EEAD4]/15 text-[#5EEAD4] shadow-sm"
                    : "border-teal-800/50 bg-[#0D1B1E] text-slate-400 hover:text-slate-200"
                }`}
              >
                {moda === "Pelari" ? (
                  <Footprints className="h-4 w-4" />
                ) : (
                  <Bike className="h-4 w-4" />
                )}
                <span>{moda}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TARGET JARAK HARIAN & MINGGUAN */}
      <div className="rounded-2xl border border-teal-800/50 bg-[#15282D] p-5 shadow-lg">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-[#5EEAD4]" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Target Jarak Tempuh
          </h3>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-teal-800/50 bg-[#0D1B1E] p-3">
            <label className="block text-[11px] text-slate-400">
              Target Harian (KM)
            </label>
            <input
              type="number"
              min="1"
              max="500"
              value={profil.targetHarianKm}
              onChange={(e) =>
                setProfil({
                  ...profil,
                  targetHarianKm: Number(e.target.value) || 1,
                })
              }
              className="mt-1.5 w-full rounded-lg border border-teal-800/60 bg-[#15282D] px-3 py-1.5 text-sm font-bold text-white focus:border-[#5EEAD4] focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-teal-800/50 bg-[#0D1B1E] p-3">
            <label className="block text-[11px] text-slate-400">
              Target Mingguan (KM)
            </label>
            <input
              type="number"
              min="1"
              max="3000"
              value={profil.targetMingguanKm}
              onChange={(e) =>
                setProfil({
                  ...profil,
                  targetMingguanKm: Number(e.target.value) || 1,
                })
              }
              className="mt-1.5 w-full rounded-lg border border-teal-800/60 bg-[#15282D] px-3 py-1.5 text-sm font-bold text-white focus:border-[#5EEAD4] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* MANAJEMEN DATA & PERANGKAT */}
      <div className="rounded-2xl border border-teal-800/50 bg-[#15282D] p-5 shadow-lg space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#5EEAD4]" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Data & Penyimpanan Lokal
          </h3>
        </div>

        <button
          type="button"
          onClick={handleEksporData}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-teal-700/60 bg-[#0D1B1E] py-3 text-xs font-bold text-[#5EEAD4] hover:bg-teal-950/60 active:scale-[0.99] transition-all"
        >
          <Download className="h-4 w-4" />
          <span>Unduh Backup Riwayat (.JSON)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (window.confirm("Ganti peran akan menghapus sesi aktif. Lanjutkan?")) {
              if (typeof onLogout === 'function') onLogout();
            }
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-900/60 bg-amber-950/30 py-3 text-xs font-bold text-amber-400 hover:bg-amber-950/50 transition-all"
        >
          <LogOut className="h-4 w-4" />
          <span>Ganti Peran / Keluar</span>
        </button>

        {!konfirmasiReset ? (
          <button
            type="button"
            onClick={() => setKonfirmasiReset(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-900/60 bg-rose-950/30 py-3 text-xs font-bold text-rose-400 hover:bg-rose-950/50 transition-all"
          >
            <Trash2 className="h-4 w-4" />
            <span>Reset Semua Riwayat Perjalanan</span>
          </button>
        ) : (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Yakin hapus semua catatan perjalanan?</span>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={handleKonfirmasiReset}
                className="flex-1 rounded-lg bg-rose-600 py-2 font-bold text-white hover:bg-rose-500"
              >
                Ya, Hapus
              </button>
              <button
                type="button"
                onClick={() => setKonfirmasiReset(false)}
                className="flex-1 rounded-lg bg-[#0D1B1E] py-2 font-semibold text-slate-300"
              >
                Batal
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}