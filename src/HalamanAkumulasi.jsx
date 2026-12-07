import React, { useState } from "react";
import { Clock, TrendingUp, Fuel, Footprints, Bike } from "lucide-react";

export default function HalamanAkumulasi({ riwayat = [], trips = [], history = [] }) {
  const [periodeAktif, setPeriodeAktif] = useState("harian");

  // Cek status reset & data tersimpan di localStorage
  const sudahDireset = localStorage.getItem("baynet_reset_aktif") === "true";
  const riwayatLokal = (() => {
    try {
      const saved = localStorage.getItem("baynet_riwayat");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  })();

  // Ambil target dari Halaman Akun jika sudah diatur user
  const profilTersimpan = (() => {
    try {
      const saved = localStorage.getItem("baynet_profil");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  })();

  const dataDariApp =
    riwayat.length > 0
      ? riwayat
      : trips.length > 0
      ? trips
      : history.length > 0
      ? history
      : riwayatLokal;

  // Kalender real-time saat ini
  const sekarang = new Date();
  const tahunIni = sekarang.getFullYear();
  const bulanIni = sekarang.getMonth(); // 0 - 11
  const tanggalHariIni = sekarang.getDate(); // 1 - 31
  const namaBulanSingkat = sekarang.toLocaleDateString("id-ID", { month: "short" });
  const jumlahHariBulanIni = new Date(tahunIni, bulanIni + 1, 0).getDate();

  // Indeks hari dalam minggu (Senin = 0, Selasa = 1, Rabu = 2, ..., Minggu = 6)
  const indexHariIni = (sekarang.getDay() + 6) % 7;

  // Awal minggu ini (Senin 00:00) & akhir minggu ini (Minggu 23:59)
  const awalMingguIni = new Date(tahunIni, bulanIni, tanggalHariIni - indexHariIni, 0, 0, 0);
  const akhirMingguIni = new Date(tahunIni, bulanIni, tanggalHariIni - indexHariIni + 6, 23, 59, 59);

  // Format helper durasi & kecepatan
  const formatDurasiTeks = (detik) => {
    if (!detik || detik <= 0) return "00:00:00";
    const j = String(Math.floor(detik / 3600)).padStart(2, "0");
    const m = String(Math.floor((detik % 3600) / 60)).padStart(2, "0");
    const d = String(detik % 60).padStart(2, "0");
    return `${j}:${m}:${d}`;
  };

  const formatRingkasWaktu = (totalDetik) => {
    if (!totalDetik || totalDetik <= 0) return "0 Menit";
    const jam = Math.floor(totalDetik / 3600);
    const menit = Math.floor((totalDetik % 3600) / 60);
    if (jam > 0) return `${jam} Jam ${menit} Menit`;
    if (menit > 0) return `${menit} Menit`;
    return `${totalDetik} Detik`;
  };

  // Normalisasi semua sesi perjalanan dari App.jsx / localStorage
  const semuaSesi = dataDariApp.map((item, idx) => {
    const waktuTimestamp =
      typeof item.id === "number" && item.id > 1000000000000
        ? new Date(item.id)
        : sekarang;
    const jarakVal = Number(item.jarak ?? item.jarakKm ?? item.distanceKm ?? item.distance ?? 0);
    const detikVal = Number(item.durationSec ?? item.detikDurasi ?? 0);
    const speedVal = Number(item.avgSpeedKmh ?? 0);

    return {
      id: item.id || idx + 1,
      tanggalObj: waktuTimestamp,
      mode: item.mode || item.activity || "Pelari",
      waktu: item.waktu || item.time || "Baru saja",
      rute: item.rute || item.title || item.route || "Pelacakan GPS BAYNET",
      durasi: item.durasi || (detikVal > 0 ? formatDurasiTeks(detikVal) : "00:15:00"),
      kecepatan:
        item.kecepatan ||
        (speedVal > 0 ? `${speedVal.toFixed(1)} KM/J` : "0.0 KM/J"),
      jarak: jarakVal,
      detik: detikVal,
    };
  });

  // Saring sesi khusus hari ini berdasarkan tanggal kalender
  const sesiHariIni = semuaSesi.filter(
    (s) =>
      s.tanggalObj.getFullYear() === tahunIni &&
      s.tanggalObj.getMonth() === bulanIni &&
      s.tanggalObj.getDate() === tanggalHariIni
  );

  // 1. KALKULASI HARIAN
  const totalJarakHarian = sesiHariIni.reduce((total, item) => total + item.jarak, 0);
  const totalDetikHarian = sesiHariIni.reduce((total, item) => total + item.detik, 0);
  const targetHarian = Number(profilTersimpan?.targetHarianKm) || 10;
  const persenHarian = Math.min(Math.round((totalJarakHarian / targetHarian) * 100), 100);
  const rataRataHarian =
    totalDetikHarian > 0
      ? ((totalJarakHarian / totalDetikHarian) * 3600).toFixed(1).replace(".", ",")
      : "0,0";

  // 2. KALKULASI MINGGUAN (Sen - Min sesuai kalender minggu berjalan)
  const labelHari = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
  const rekapanHarianMingguIni = labelHari.map((hari, idx) => {
    const tanggalTarget = new Date(
      tahunIni,
      bulanIni,
      tanggalHariIni - indexHariIni + idx
    );
    const totalHariTersebut = semuaSesi
      .filter(
        (s) =>
          s.tanggalObj.getFullYear() === tanggalTarget.getFullYear() &&
          s.tanggalObj.getMonth() === tanggalTarget.getMonth() &&
          s.tanggalObj.getDate() === tanggalTarget.getDate()
      )
      .reduce((sum, s) => sum + s.jarak, 0);

    return {
      hari,
      isHariIni: idx === indexHariIni,
      km: Number(totalHariTersebut.toFixed(2)),
    };
  });

  const sesiMingguIni = semuaSesi.filter(
    (s) => s.tanggalObj >= awalMingguIni && s.tanggalObj <= akhirMingguIni
  );
  const totalJarakMingguan = rekapanHarianMingguIni.reduce((sum, d) => sum + d.km, 0);
  const totalDetikMingguan = sesiMingguIni.reduce((sum, s) => sum + s.detik, 0);
  const targetMingguan = Number(profilTersimpan?.targetMingguanKm) || 50;
  const persenMingguan = Math.min(
    Math.round((totalJarakMingguan / targetMingguan) * 100),
    100
  );
  const rataRataMingguan =
    totalDetikMingguan > 0
      ? ((totalJarakMingguan / totalDetikMingguan) * 3600).toFixed(1).replace(".", ",")
      : "0,0";

  // 3. KALKULASI BULANAN (Dinamis sesuai bulan & jumlah hari kalender saat ini)
  const sesiBulanIni = semuaSesi.filter(
    (s) =>
      s.tanggalObj.getFullYear() === tahunIni &&
      s.tanggalObj.getMonth() === bulanIni
  );

  const rentangMinggu = [
    { nomor: 1, mulai: 1, akhir: 7 },
    { nomor: 2, mulai: 8, akhir: 14 },
    { nomor: 3, mulai: 15, akhir: 21 },
    { nomor: 4, mulai: 22, akhir: jumlahHariBulanIni },
  ];

  const rekapanMingguanBulanIni = rentangMinggu.map((m) => {
    const isAktif = tanggalHariIni >= m.mulai && tanggalHariIni <= m.akhir;
    const totalKmMinggu = sesiBulanIni
      .filter((s) => {
        const tgl = s.tanggalObj.getDate();
        return tgl >= m.mulai && tgl <= m.akhir;
      })
      .reduce((sum, s) => sum + s.jarak, 0);

    return {
      label: isAktif ? `Minggu ${m.nomor} (Aktif)` : `Minggu ${m.nomor}`,
      periode: `${m.mulai} – ${m.akhir} ${namaBulanSingkat}`,
      km: Number(totalKmMinggu.toFixed(2)),
    };
  });

  const totalJarakBulanan = rekapanMingguanBulanIni.reduce((sum, m) => sum + m.km, 0);
  const totalDetikBulanan = sesiBulanIni.reduce((sum, s) => sum + s.detik, 0);
  const targetBulanan = targetMingguan * 4;
  const persenBulanan = Math.min(
    Math.round((totalJarakBulanan / targetBulanan) * 100),
    100
  );
  const rataRataBulanan =
    totalDetikBulanan > 0
      ? ((totalJarakBulanan / totalDetikBulanan) * 3600).toFixed(1).replace(".", ",")
      : "0,0";

  // Data ringkasan dinamis sesuai tab periode yang dipilih
  const ringkasanPilihan = {
    harian: {
      judul: `AKUMULASI HARI INI (${sekarang.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "short",
      }).toUpperCase()})`,
      jarak: totalJarakHarian.toFixed(2),
      target: targetHarian,
      persen: persenHarian,
      waktu: formatRingkasWaktu(totalDetikHarian),
      rataRata: `${rataRataHarian} KM/J`,
      bbm: `${(totalJarakHarian / 45).toFixed(2).replace(".", ",")} Liter`,
    },
    mingguan: {
      judul: "AKUMULASI JARAK 1 MINGGU",
      jarak: totalJarakMingguan.toFixed(2),
      target: targetMingguan,
      persen: persenMingguan,
      waktu: formatRingkasWaktu(totalDetikMingguan),
      rataRata: `${rataRataMingguan} KM/J`,
      bbm: `${(totalJarakMingguan / 45).toFixed(2).replace(".", ",")} Liter`,
    },
    bulanan: {
      judul: `AKUMULASI BULAN ${sekarang
        .toLocaleDateString("id-ID", { month: "long", year: "numeric" })
        .toUpperCase()}`,
      jarak: totalJarakBulanan.toFixed(2),
      target: targetBulanan,
      persen: persenBulanan,
      waktu: formatRingkasWaktu(totalDetikBulanan),
      rataRata: `${rataRataBulanan} KM/J`,
      bbm: `${(totalJarakBulanan / 45).toFixed(2).replace(".", ",")} Liter`,
    },
  }[periodeAktif];

  return (
    <div translate="no" className="space-y-4 pb-24 text-white">
      {/* SWITCHER PERIODE: HARIAN / MINGGUAN / BULANAN */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#1E3A40] bg-[#15282D] p-1.5">
        {[
          { id: "harian", label: "Harian" },
          { id: "mingguan", label: "1 Minggu" },
          { id: "bulanan", label: "1 Bulan" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setPeriodeAktif(tab.id)}
            className={`rounded-xl py-2 text-xs font-bold transition-all ${
              periodeAktif === tab.id
                ? "bg-[#5EEAD4] text-[#0D1B1E] shadow-md"
                : "text-slate-300 hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* KARTU UTAMA: PROGRESS JARAK & TARGET */}
      <div className="rounded-2xl border border-[#1E3A40] bg-[#15282D] p-5 shadow-lg">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-wider text-[#5EEAD4]">
            {ringkasanPilihan.judul}
          </span>
          <span className="shrink-0 rounded-full bg-[#1C383E] px-3 py-1 text-xs font-semibold text-[#5EEAD4]">
            Target {ringkasanPilihan.persen}%
          </span>
        </div>

        <div className="mb-3 flex items-baseline justify-between">
          <div className="flex items-baseline gap-1.5">
            <span className="text-4xl font-extrabold tracking-tight text-white">
              {ringkasanPilihan.jarak}
            </span>
            <span className="text-sm font-bold text-[#5EEAD4]">KM</span>
          </div>
          <span className="text-xs text-slate-400">
            Target: {ringkasanPilihan.target} KM
          </span>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0D1B1E]">
          <div
            className="h-full rounded-full bg-[#5EEAD4] transition-all duration-500"
            style={{ width: `${ringkasanPilihan.persen}%` }}
          />
        </div>
      </div>

      {/* 3 KARTU STATISTIK RINGKAS */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-[#1E3A40] bg-[#15282D] p-3.5">
          <div className="mb-1.5 flex items-center gap-1.5 text-[#5EEAD4]">
            <Clock className="h-3.5 w-3.5" />
            <span className="text-[10px] font-bold tracking-wider">TOTAL WAKTU</span>
          </div>
          <p className="text-sm font-bold text-white">{ringkasanPilihan.waktu}</p>
        </div>

        <div className="rounded-2xl border border-[#1E3A40] bg-[#15282D] p-3.5">
          <div className="mb-1.5 flex items-center gap-1.5 text-[#5EEAD4]">
            <TrendingUp className="h-3.5 w-3.5" />
            <span className="text-[10px] font-bold tracking-wider">RATA-RATA</span>
          </div>
          <p className="text-sm font-bold text-white">{ringkasanPilihan.rataRata}</p>
        </div>

        <div className="rounded-2xl border border-[#1E3A40] bg-[#15282D] p-3.5">
          <div className="mb-1.5 flex items-center gap-1.5 text-[#5EEAD4]">
            <Fuel className="h-3.5 w-3.5" />
            <span className="text-[10px] font-bold tracking-wider">EST. BBM</span>
          </div>
          <p className="text-sm font-bold text-white">{ringkasanPilihan.bbm}</p>
        </div>
      </div>

      {/* REKAPAN PER 1 MINGGU (GRAFIK 7 HARI) */}
      <div className="rounded-2xl border border-[#1E3A40] bg-[#15282D] p-4 shadow-md">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold tracking-wider text-[#5EEAD4]">
              REKAPAN 1 MINGGU
            </h3>
            <p className="text-[11px] text-slate-400">
              Total minggu ini: <strong className="text-white">{totalJarakMingguan.toFixed(2)} KM</strong> / {targetMingguan} KM
            </p>
          </div>
          <span className="rounded-lg bg-[#0D1B1E] px-2.5 py-1 text-xs font-bold text-[#5EEAD4]">
            {persenMingguan}%
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5 pt-2">
          {rekapanHarianMingguIni.map((item) => {
            const tinggiBatang = Math.min(Math.round((item.km / 15) * 100), 100);
            return (
              <div key={item.hari} className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-semibold text-slate-300">
                  {item.km > 0 ? item.km.toFixed(2) : "-"}
                </span>
                <div
                  className={`flex h-16 w-full items-end rounded-lg bg-[#0D1B1E] p-1 ${
                    item.isHariIni ? "ring-1 ring-[#5EEAD4]/60" : ""
                  }`}
                >
                  <div
                    className="w-full rounded-md bg-[#5EEAD4] transition-all duration-500"
                    style={{
                      height: `${item.km > 0 ? Math.max(tinggiBatang, 18) : 0}%`,
                    }}
                  />
                </div>
                <span
                  className={`text-[11px] font-medium ${
                    item.isHariIni ? "font-bold text-[#5EEAD4]" : "text-slate-400"
                  }`}
                >
                  {item.hari}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* REKAPAN PER 1 BULAN (RINCIAN MINGGU 1 - 4) */}
      <div className="rounded-2xl border border-[#1E3A40] bg-[#15282D] p-4 shadow-md">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold tracking-wider text-[#5EEAD4]">
              REKAPAN 1 BULAN
            </h3>
            <p className="text-[11px] text-slate-400">
              Total bulan ini: <strong className="text-white">{totalJarakBulanan.toFixed(2)} KM</strong> / {targetBulanan} KM
            </p>
          </div>
          <span className="rounded-lg bg-[#0D1B1E] px-2.5 py-1 text-xs font-bold text-[#5EEAD4]">
            {persenBulanan}%
          </span>
        </div>

        <div className="space-y-2.5">
          {rekapanMingguanBulanIni.map((m) => {
            const persenPerMinggu = Math.min(Math.round((m.km / targetMingguan) * 100), 100);
            return (
              <div key={m.label} className="rounded-xl bg-[#0D1B1E] p-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-white">{m.label}</span>
                    <span className="ml-2 text-[11px] text-slate-400">{m.periode}</span>
                  </div>
                  <span className="font-bold text-[#5EEAD4]">{m.km.toFixed(2)} KM</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#15282D]">
                  <div
                    className="h-full rounded-full bg-[#5EEAD4]"
                    style={{ width: `${persenPerMinggu}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* RIWAYAT PERJALANAN HARI INI */}
      <div className="space-y-2.5 pt-1">
        <h3 className="text-xs font-bold tracking-wider text-[#5EEAD4]">
          RIWAYAT PERJALANAN HARI INI
        </h3>

        {sesiHariIni.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#1E3A40] bg-[#15282D]/60 p-6 text-center text-xs text-slate-400">
            {sudahDireset
              ? "Riwayat telah direset. Mulai pelacakan baru di tab Tracker!"
              : "Belum ada riwayat perjalanan hari ini. Mulai pelacakan di tab Tracker!"}
          </div>
        ) : (
          sesiHariIni.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between rounded-2xl border border-[#1E3A40] bg-[#15282D] p-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#1C383E] px-2.5 py-0.5 text-xs font-medium text-[#5EEAD4]">
                    {item.mode === "Pelari" ? (
                      <Footprints className="h-3 w-3" />
                    ) : (
                      <Bike className="h-3 w-3" />
                    )}
                    {item.mode}
                  </span>
                  <span className="text-xs text-slate-400">{item.waktu}</span>
                </div>

                <p className="text-sm font-bold text-white">{item.rute}</p>
                <p className="text-xs text-[#5EEAD4]/80">
                  Durasi {item.durasi} • Rata-rata {item.kecepatan}
                </p>
              </div>

              <div className="text-right">
                <p className="text-xl font-extrabold text-[#5EEAD4]">
                  {item.jarak.toFixed(2)}
                </p>
                <p className="text-xs font-semibold text-slate-400">KM</p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}