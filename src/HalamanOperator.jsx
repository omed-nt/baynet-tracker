import React, { useEffect, useState, useMemo } from "react";
import { supabase } from "./supabaseClient";
import PetaBaynet from "./PetaBaynet";
import {
  Users,
  Gauge,
  RefreshCw,
  LogOut,
  MapPin,
  Menu,
  Radio,
  UserCheck,
  UserX,
  Layers,
  ClipboardList,
  Route,
  Clock,
  Fuel,
  Download,
  Calendar,
  Search,
  CheckCircle2,
  Eye,
} from "lucide-react";

export default function HalamanOperator({ akunOperator, onGantiPeran }) {
  // Navigasi halaman di dalam Dashboard Operator: 'peta' | 'laporan'
  const [halamanAktif, setHalamanAktif] = useState("peta");

  const [daftarLive, setDaftarLive] = useState([]);
  const [riwayatTim, setRiwayatTim] = useState([]);
  const [filterStatus, setFilterStatus] = useState("SEMUA"); // 'SEMUA' | 'AKTIF' | 'NONAKTIF'
  const [sidebarTerbuka, setSidebarTerbuka] = useState(false);

  // State untuk Peta Live & Street View
  const [teknisiTerpilihPeta, setTeknisiTerpilihPeta] = useState("SEMUA");
  const [fokusKoordinat, setFokusKoordinat] = useState(null);
  const [streetViewTarget, setStreetViewTarget] = useState(null);

  // State untuk Halaman Data Perjalanan Teknisi
  const [teknisiLaporanId, setTeknisiLaporanId] = useState("");
  const [filterPeriode, setFilterPeriode] = useState("SEMUA"); // 'HARI_INI' | 'SEMUA'
  const [kataKunciRute, setKataKunciRute] = useState("");

  const [sedangMemuat, setSedangMemuat] = useState(true);
  const [pesanError, setPesanError] = useState("");

  const muatDataCloud = async () => {
    setSedangMemuat(true);
    setPesanError("");

    const [resLive, resRiwayat] = await Promise.all([
      supabase.from("live_tracking").select("*").order("updated_at", { ascending: false }),
      supabase.from("riwayat_perjalanan").select("*").order("created_at", { ascending: false }),
    ]);

    if (resLive.error) {
      setPesanError(`Gagal memuat Supabase: ${resLive.error.message}`);
    } else if (resLive.data) {
      setDaftarLive(resLive.data);
    }

    if (resRiwayat.data) {
      setRiwayatTim(resRiwayat.data);
    }
    setSedangMemuat(false);
  };

  useEffect(() => {
    muatDataCloud();

    const channelLive = supabase
      .channel("operator-desktop-live-v2")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "live_tracking" },
        (payload) => {
          if (payload.eventType === "DELETE") {
            setDaftarLive((prev) =>
              prev.filter((t) => t.teknisi_id !== payload.old.teknisi_id)
            );
          } else {
            const baru = payload.new;
            setDaftarLive((prev) => {
              const ada = prev.some((t) => t.teknisi_id === baru.teknisi_id);
              return ada
                ? prev.map((t) => (t.teknisi_id === baru.teknisi_id ? baru : t))
                : [baru, ...prev];
            });
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "riwayat_perjalanan" },
        (payload) => {
          setRiwayatTim((prev) => [payload.new, ...prev]);
        }
      )
      .subscribe();

    const intervalRefresh = setInterval(muatDataCloud, 4000);

    return () => {
      supabase.removeChannel(channelLive);
      clearInterval(intervalRefresh);
    };
  }, []);

  const handleKeluarAkun = () => {
    sessionStorage.removeItem("baynet_role_session");
    localStorage.removeItem("baynet_role_session");
    if (typeof onGantiPeran === "function") {
      onGantiPeran();
    } else {
      window.location.reload();
    }
  };

  const fokusKeTeknisi = (tek) => {
    setTeknisiTerpilihPeta(tek.teknisi_id);
    if (tek.lat && tek.lng) {
      setFokusKoordinat({
        lat: Number(tek.lat),
        lng: Number(tek.lng),
        ts: Date.now(),
      });
    }
  };

  const bukaStreetViewTeknisi = (tek) => {
    if (!tek.lat || !tek.lng) return;
    setTeknisiTerpilihPeta(tek.teknisi_id);
    setStreetViewTarget({
      lat: Number(tek.lat),
      lng: Number(tek.lng),
      label: `Teknisi: ${tek.nama}`,
      ts: Date.now(),
    });
  };

  // Gabungkan daftar unik seluruh teknisi
  const daftarSemuaTeknisiUnik = useMemo(() => {
    const mapTeknisi = new Map();

    daftarLive.forEach((t) => {
      mapTeknisi.set(t.teknisi_id, {
        id: t.teknisi_id,
        nama: t.nama,
        divisi: t.divisi || "Teknisi Lapangan",
        status: t.status,
      });
    });

    riwayatTim.forEach((r) => {
      if (!mapTeknisi.has(r.teknisi_id)) {
        mapTeknisi.set(r.teknisi_id, {
          id: r.teknisi_id,
          nama: r.nama_teknisi || "Teknisi BAYNET",
          divisi: "Teknisi Lapangan",
          status: "idle",
        });
      }
    });

    return Array.from(mapTeknisi.values());
  }, [daftarLive, riwayatTim]);

  useEffect(() => {
    if (halamanAktif === "laporan" && !teknisiLaporanId && daftarSemuaTeknisiUnik.length > 0) {
      setTeknisiLaporanId(daftarSemuaTeknisiUnik[0].id);
    }
  }, [halamanAktif, teknisiLaporanId, daftarSemuaTeknisiUnik]);

  const teknisiAktifList = daftarLive.filter((t) => t.status === "running");
  const teknisiTidakAktifList = daftarLive.filter((t) => t.status !== "running");

  const daftarTersaringPeta =
    filterStatus === "AKTIF"
      ? teknisiAktifList
      : filterStatus === "NONAKTIF"
      ? teknisiTidakAktifList
      : daftarLive;

  const infoTeknisiLaporan = daftarSemuaTeknisiUnik.find((t) => t.id === teknisiLaporanId);

  const logPerjalananTeknisi = useMemo(() => {
    if (!teknisiLaporanId) return [];
    const hariIniStr = new Date().toISOString().slice(0, 10);

    return riwayatTim.filter((item) => {
      if (item.teknisi_id !== teknisiLaporanId) return false;
      if (filterPeriode === "HARI_INI" && item.created_at) {
        if (!item.created_at.startsWith(hariIniStr)) return false;
      }
      if (kataKunciRute.trim()) {
        const q = kataKunciRute.toLowerCase();
        const cocokRute = (item.rute || "").toLowerCase().includes(q);
        const cocokMode = (item.mode || "").toLowerCase().includes(q);
        if (!cocokRute && !cocokMode) return false;
      }
      return true;
    });
  }, [riwayatTim, teknisiLaporanId, filterPeriode, kataKunciRute]);

  const ringkasanTeknisi = useMemo(() => {
    const totalKm = logPerjalananTeknisi.reduce(
      (sum, r) => sum + (Number(r.jarak_km) || 0),
      0
    );
    const totalDetik = logPerjalananTeknisi.reduce(
      (sum, r) => sum + (Number(r.durasi_detik) || 0),
      0
    );
    const rataKecepatan =
      totalDetik > 0 ? (totalKm / (totalDetik / 3600)).toFixed(1) : "0.0";
    const estimasiBbmLiter = (totalKm / 45).toFixed(2);

    return {
      totalKm,
      totalSesi: logPerjalananTeknisi.length,
      rataKecepatan,
      estimasiBbmLiter,
    };
  }, [logPerjalananTeknisi]);

  const handleExportCSV = () => {
    if (!infoTeknisiLaporan || logPerjalananTeknisi.length === 0) return;

    const header = ["Tanggal", "Nama Teknisi", "Moda", "Rute", "Durasi", "Kecepatan", "Jarak (KM)"];
    const rows = logPerjalananTeknisi.map((r) => [
      r.created_at ? new Date(r.created_at).toLocaleString("id-ID") : "-",
      r.nama_teknisi || infoTeknisiLaporan.nama,
      r.mode || "-",
      `"${(r.rute || "-").replace(/"/g, '""')}"`,
      r.durasi || "-",
      r.kecepatan || "-",
      Number(r.jarak_km || 0).toFixed(2),
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [header.join(","), ...rows.map((e) => e.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `Laporan_Perjalanan_${infoTeknisiLaporan.nama.replace(/\s+/g, "_")}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      translate="no"
      className="flex h-screen w-screen overflow-hidden bg-[#071012] text-white font-sans select-none"
    >
      {/* ==================== RAIL SIDEBAR KIRI ==================== */}
      <aside
        className={`z-40 flex h-full shrink-0 flex-col border-r border-teal-900/50 bg-[#0D1B1E] py-4 transition-all duration-200 ${
          sidebarTerbuka ? "w-56 px-3 items-stretch" : "w-20 px-2 items-center"
        }`}
      >
        <button
          type="button"
          onClick={() => setSidebarTerbuka((prev) => !prev)}
          title="Perluas / Kecilkan Menu"
          className={`mb-6 flex items-center gap-3 rounded-xl p-2.5 text-slate-300 hover:bg-[#15282D] hover:text-[#5EEAD4] transition-colors ${
            sidebarTerbuka ? "justify-start" : "justify-center"
          }`}
        >
          <Menu className="h-6 w-6 shrink-0" />
          {sidebarTerbuka && (
            <span className="text-xs font-extrabold tracking-wider text-white">
              MENU OPERATOR
            </span>
          )}
        </button>

        <nav className="flex flex-1 flex-col gap-4">
          {/* 1. Semua Teknisi (Peta) */}
          <button
            type="button"
            onClick={() => {
              setHalamanAktif("peta");
              setFilterStatus("SEMUA");
              setTeknisiTerpilihPeta("SEMUA");
            }}
            className={`group flex items-center gap-3 transition-all ${
              sidebarTerbuka ? "flex-row px-2 py-1.5 rounded-xl" : "flex-col text-center"
            } ${
              halamanAktif === "peta" && filterStatus === "SEMUA"
                ? "text-[#5EEAD4]"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <div
              className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-all ${
                halamanAktif === "peta" && filterStatus === "SEMUA"
                  ? "border-[#5EEAD4] bg-[#15282D] shadow-lg shadow-[#5EEAD4]/15"
                  : "border-teal-900/60 bg-[#112226] group-hover:border-teal-700"
              }`}
            >
              <Layers className="h-5 w-5" />
              <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#5EEAD4] px-1 text-[10px] font-extrabold text-[#0D1B1E]">
                {daftarLive.length}
              </span>
            </div>
            <span className="text-[11px] font-semibold leading-tight">
              Semua<br className={sidebarTerbuka ? "hidden" : "inline"} /> Teknisi
            </span>
          </button>

          {/* 2. Teknisi Aktif (Peta) */}
          <button
            type="button"
            onClick={() => {
              setHalamanAktif("peta");
              setFilterStatus("AKTIF");
              setTeknisiTerpilihPeta("SEMUA");
            }}
            className={`group flex items-center gap-3 transition-all ${
              sidebarTerbuka ? "flex-row px-2 py-1.5 rounded-xl" : "flex-col text-center"
            } ${
              halamanAktif === "peta" && filterStatus === "AKTIF"
                ? "text-emerald-400"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <div
              className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-all ${
                halamanAktif === "peta" && filterStatus === "AKTIF"
                  ? "border-emerald-400 bg-emerald-950/50 shadow-lg shadow-emerald-500/15"
                  : "border-teal-900/60 bg-[#112226] group-hover:border-teal-700"
              }`}
            >
              <UserCheck className="h-5 w-5" />
              <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-emerald-400 px-1 text-[10px] font-extrabold text-[#0D1B1E]">
                {teknisiAktifList.length}
              </span>
            </div>
            <span className="text-[11px] font-semibold leading-tight">
              Teknisi<br className={sidebarTerbuka ? "hidden" : "inline"} /> Aktif
            </span>
          </button>

          {/* 3. Teknisi Tidak Aktif (Peta) */}
          <button
            type="button"
            onClick={() => {
              setHalamanAktif("peta");
              setFilterStatus("NONAKTIF");
              setTeknisiTerpilihPeta("SEMUA");
            }}
            className={`group flex items-center gap-3 transition-all ${
              sidebarTerbuka ? "flex-row px-2 py-1.5 rounded-xl" : "flex-col text-center"
            } ${
              halamanAktif === "peta" && filterStatus === "NONAKTIF"
                ? "text-amber-400"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <div
              className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-all ${
                halamanAktif === "peta" && filterStatus === "NONAKTIF"
                  ? "border-amber-400 bg-amber-950/50 shadow-lg shadow-amber-500/15"
                  : "border-teal-900/60 bg-[#112226] group-hover:border-teal-700"
              }`}
            >
              <UserX className="h-5 w-5" />
              <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-extrabold text-[#0D1B1E]">
                {teknisiTidakAktifList.length}
              </span>
            </div>
            <span className="text-[11px] font-semibold leading-tight">
              Tidak<br className={sidebarTerbuka ? "hidden" : "inline"} /> Aktif
            </span>
          </button>

          <div className="my-1 border-t border-teal-900/60" />

          {/* 4. Halaman Data Perjalanan Teknisi */}
          <button
            type="button"
            onClick={() => setHalamanAktif("laporan")}
            className={`group flex items-center gap-3 transition-all ${
              sidebarTerbuka ? "flex-row px-2 py-1.5 rounded-xl" : "flex-col text-center"
            } ${
              halamanAktif === "laporan"
                ? "text-sky-400"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <div
              className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-all ${
                halamanAktif === "laporan"
                  ? "border-sky-400 bg-sky-950/50 shadow-lg shadow-sky-500/15"
                  : "border-teal-900/60 bg-[#112226] group-hover:border-teal-700"
              }`}
            >
              <ClipboardList className="h-5 w-5" />
            </div>
            <span className="text-[11px] font-semibold leading-tight">
              Data<br className={sidebarTerbuka ? "hidden" : "inline"} /> Perjalanan
            </span>
          </button>
        </nav>

        <button
          type="button"
          onClick={handleKeluarAkun}
          title="Keluar dari Akun Operator"
          className={`mt-auto flex items-center gap-2.5 rounded-2xl border border-rose-500/50 bg-rose-950/50 p-3 text-rose-300 hover:bg-rose-600 hover:text-white active:scale-95 transition-all cursor-pointer ${
            sidebarTerbuka ? "justify-center" : "flex-col"
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span className="text-[11px] font-bold">Keluar</span>
        </button>
      </aside>

      {/* ==================== AREA UTAMA DESKTOP ==================== */}
      <div className="relative flex flex-1 flex-col h-full overflow-hidden">
        {/* TOP HEADER DESKTOP */}
        <header className="z-30 flex items-center justify-between border-b border-teal-900/50 bg-[#0D1B1E]/95 px-6 py-3 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#5EEAD4]/40 bg-[#15282D] text-[#5EEAD4]">
              {halamanAktif === "peta" ? (
                <Users className="h-5 w-5" />
              ) : (
                <ClipboardList className="h-5 w-5 text-sky-400" />
              )}
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-wide text-white">
                {halamanAktif === "peta"
                  ? "OPERATOR DASBOR • PANTAU LIVE"
                  : "DATA PERJALANAN TEKNISI"}
              </h1>
              <p className="flex items-center gap-1.5 text-xs text-[#5EEAD4]">
                <span className="h-2 w-2 rounded-full bg-[#5EEAD4] animate-ping" />
                <span>
                  {akunOperator?.nama || "Operator"} • BAYNET Fleet Control
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 rounded-full border border-teal-800/70 bg-[#15282D] px-3.5 py-1.5 text-xs font-semibold text-teal-200">
              <Radio className="h-3.5 w-3.5 text-emerald-400" />
              <span>
                {teknisiAktifList.length} Aktif • {teknisiTidakAktifList.length} Standby
              </span>
            </div>

            <button
              type="button"
              onClick={muatDataCloud}
              title="Sinkronisasi Data Terbaru"
              className="flex items-center gap-1.5 rounded-xl border border-teal-800/70 bg-[#15282D] px-3.5 py-2 text-xs font-semibold text-[#5EEAD4] hover:bg-[#1C383E] transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${sedangMemuat ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        {/* BANNER ERROR SUPABASE JIKA ADA */}
        {pesanError && (
          <div className="z-30 mx-6 mt-3 rounded-xl border border-rose-500/50 bg-rose-950/90 px-4 py-2.5 text-xs font-medium text-rose-200 shadow-lg">
            {pesanError}
          </div>
        )}

        {/* ==================== HALAMAN 1: PETA LIVE MONITORING ==================== */}
        {halamanAktif === "peta" && (
          <div className="relative flex-1 w-full h-full">
            <PetaBaynet
              markersArmada={daftarTersaringPeta}
              fokusPos={fokusKoordinat}
              showDefaultMarker={false}
              showDefaultPolyline={false}
              enableStreetView={true}
              streetViewTarget={streetViewTarget}
              onTutupStreetView={() => setStreetViewTarget(null)}
              tampilkanTombolLokasi={true}
              posisiKontrolKananBawah="bottom-52 right-6"
            />

            {/* BAR TEKNISI TERPANTAU DI BAWAH */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[450] flex flex-col gap-2 bg-gradient-to-t from-[#071012]/90 via-[#071012]/30 to-transparent px-6 pb-5 pt-10">
              <div className="pointer-events-auto rounded-2xl border border-teal-800/70 bg-[#0D1B1E]/95 p-4 shadow-2xl backdrop-blur-md">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-extrabold tracking-wider text-[#5EEAD4]">
                    <MapPin className="h-4 w-4" />
                    <span>
                      {filterStatus === "AKTIF"
                        ? `TEKNISI AKTIF (${daftarTersaringPeta.length})`
                        : filterStatus === "NONAKTIF"
                        ? `TEKNISI TIDAK AKTIF (${daftarTersaringPeta.length})`
                        : `TEKNISI TERPANTAU (${daftarTersaringPeta.length})`}
                    </span>
                  </div>

                  <span className="text-[11px] text-slate-400">
                    Klik kartu untuk fokus GPS • Seret ikon Pegman ke peta untuk Street View
                  </span>
                </div>

                {daftarTersaringPeta.length === 0 ? (
                  <div className="py-3 text-center text-xs italic text-slate-400">
                    {filterStatus === "AKTIF"
                      ? "Tidak ada teknisi yang sedang bergerak saat ini..."
                      : filterStatus === "NONAKTIF"
                      ? "Tidak ada teknisi dalam status standby/tidak aktif..."
                      : "Belum ada teknisi yang aktif..."}
                  </div>
                ) : (
                  <div className="grid max-h-40 grid-cols-1 gap-2.5 overflow-y-auto pr-1 md:grid-cols-2 lg:grid-cols-3">
                    {daftarTersaringPeta.map((tek) => {
                      const isAktif = tek.status === "running";
                      const terpilih = teknisiTerpilihPeta === tek.teknisi_id;

                      return (
                        <div
                          key={tek.teknisi_id}
                          onClick={() => fokusKeTeknisi(tek)}
                          className={`cursor-pointer rounded-xl border p-3 transition-all ${
                            terpilih
                              ? "border-[#5EEAD4] bg-[#193238]"
                              : "border-teal-800/60 bg-[#15282D]/90 hover:border-teal-600"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-bold text-white">
                              {tek.nama}
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                isAktif
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-amber-500/20 text-amber-300"
                              }`}
                            >
                              {isAktif ? "● AKTIF" : "● TIDAK AKTIF"}
                            </span>
                          </div>

                          <p className="mt-0.5 truncate text-[11px] text-slate-400">
                            {tek.divisi} • {tek.mode}
                          </p>

                          <div className="mt-2 flex items-center justify-between gap-2 border-t border-teal-800/40 pt-1.5 text-[11px]">
                            <span className="flex items-center gap-1 text-slate-300">
                              <Gauge className="h-3 w-3 text-[#5EEAD4]" />
                              {Number(tek.kecepatan || 0).toFixed(1)} KM/J
                            </span>

                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  bukaStreetViewTeknisi(tek);
                                }}
                                className="flex items-center gap-1 font-bold text-amber-300 hover:underline"
                              >
                                <Eye className="h-3 w-3" />
                                <span>Street View</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setTeknisiLaporanId(tek.teknisi_id);
                                  setHalamanAktif("laporan");
                                }}
                                className="font-bold text-sky-400 hover:underline"
                              >
                                Riwayat →
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== HALAMAN 2: DATA PERJALANAN TEKNISI ==================== */}
        {halamanAktif === "laporan" && (
          <div className="flex-1 overflow-y-auto bg-[#091315] p-6 space-y-6">
            <div className="rounded-2xl border border-teal-800/60 bg-[#0D1B1E] p-5 shadow-xl">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div className="flex-1 max-w-md">
                  <label className="mb-2 block text-xs font-bold tracking-wider text-[#5EEAD4]">
                    PILIH TEKNISI LAPANGAN
                  </label>
                  <select
                    value={teknisiLaporanId}
                    onChange={(e) => setTeknisiLaporanId(e.target.value)}
                    className="w-full rounded-xl border border-teal-700/70 bg-[#15282D] px-4 py-2.5 text-sm font-semibold text-white focus:border-[#5EEAD4] focus:outline-none"
                  >
                    {daftarSemuaTeknisiUnik.length === 0 ? (
                      <option value="">Belum ada data teknisi</option>
                    ) : (
                      daftarSemuaTeknisiUnik.map((tek) => (
                        <option key={tek.id} value={tek.id}>
                          {tek.nama} — {tek.divisi} ({tek.id})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex rounded-xl border border-teal-800/70 bg-[#15282D] p-1">
                    <button
                      type="button"
                      onClick={() => setFilterPeriode("SEMUA")}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                        filterPeriode === "SEMUA"
                          ? "bg-[#5EEAD4] text-[#0D1B1E]"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      Semua Waktu
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterPeriode("HARI_INI")}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                        filterPeriode === "HARI_INI"
                          ? "bg-[#5EEAD4] text-[#0D1B1E]"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      Hari Ini
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleExportCSV}
                    disabled={logPerjalananTeknisi.length === 0}
                    className="flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-950/50 px-4 py-2 text-xs font-bold text-sky-300 hover:bg-sky-900/60 disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {daftarSemuaTeknisiUnik.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-teal-900/50 pt-4">
                  <span className="text-[11px] font-semibold text-slate-400 mr-1">
                    Pilih Cepat:
                  </span>
                  {daftarSemuaTeknisiUnik.map((tek) => {
                    const aktif = tek.id === teknisiLaporanId;
                    return (
                      <button
                        key={tek.id}
                        type="button"
                        onClick={() => setTeknisiLaporanId(tek.id)}
                        className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                          aktif
                            ? "border-[#5EEAD4] bg-[#5EEAD4]/15 text-[#5EEAD4]"
                            : "border-teal-800/60 bg-[#15282D] text-slate-300 hover:border-teal-600"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            tek.status === "running" ? "bg-emerald-400" : "bg-slate-500"
                          }`}
                        />
                        <span>{tek.nama}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 4 KARTU RINGKASAN PERFORMA */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-teal-800/60 bg-[#0D1B1E] p-4 shadow-md">
                <div className="flex items-center gap-2 text-xs font-bold text-[#5EEAD4]">
                  <Route className="h-4 w-4" />
                  <span>TOTAL JARAK TEMPUH</span>
                </div>
                <p className="mt-2 text-2xl font-extrabold text-white">
                  {ringkasanTeknisi.totalKm.toFixed(2)}{" "}
                  <span className="text-xs font-bold text-[#5EEAD4]">KM</span>
                </p>
              </div>

              <div className="rounded-2xl border border-teal-800/60 bg-[#0D1B1E] p-4 shadow-md">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>JUMLAH PERJALANAN</span>
                </div>
                <p className="mt-2 text-2xl font-extrabold text-white">
                  {ringkasanTeknisi.totalSesi}{" "}
                  <span className="text-xs font-bold text-slate-400">Sesi</span>
                </p>
              </div>

              <div className="rounded-2xl border border-teal-800/60 bg-[#0D1B1E] p-4 shadow-md">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                  <Gauge className="h-4 w-4" />
                  <span>RATA-RATA KECEPATAN</span>
                </div>
                <p className="mt-2 text-2xl font-extrabold text-white">
                  {ringkasanTeknisi.rataKecepatan}{" "}
                  <span className="text-xs font-bold text-slate-400">KM/J</span>
                </p>
              </div>

              <div className="rounded-2xl border border-teal-800/60 bg-[#0D1B1E] p-4 shadow-md">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                  <Fuel className="h-4 w-4" />
                  <span>ESTIMASI KONSUMSI BBM</span>
                </div>
                <p className="mt-2 text-2xl font-extrabold text-white">
                  {ringkasanTeknisi.estimasiBbmLiter}{" "}
                  <span className="text-xs font-bold text-slate-400">Liter</span>
                </p>
              </div>
            </div>

            {/* TABEL LOG RIWAYAT PERJALANAN */}
            <div className="rounded-2xl border border-teal-800/60 bg-[#0D1B1E] p-5 shadow-xl">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-extrabold tracking-wide text-white">
                    LOG RIWAYAT RUTE:{" "}
                    <span className="text-[#5EEAD4]">
                      {infoTeknisiLaporan?.nama || "Belum Dipilih"}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400">
                    Rekaman otomatis setiap kali teknisi menekan tombol Stop di aplikasi lapangan
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={kataKunciRute}
                    onChange={(e) => setKataKunciRute(e.target.value)}
                    placeholder="Cari nama rute / moda..."
                    className="w-full rounded-xl border border-teal-800/70 bg-[#15282D] py-2 pr-3 pl-9 text-xs text-white placeholder-slate-500 focus:border-[#5EEAD4] focus:outline-none"
                  />
                </div>
              </div>

              {logPerjalananTeknisi.length === 0 ? (
                <div className="rounded-xl border border-dashed border-teal-800/60 bg-[#15282D]/40 py-10 text-center text-xs text-slate-400">
                  Belum ada catatan perjalanan selesai untuk teknisi ini pada filter yang dipilih.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-teal-800/60 text-[11px] uppercase tracking-wider text-teal-300/80">
                        <th className="py-3 pr-4">Waktu Selesai</th>
                        <th className="py-3 pr-4">Rute / Keterangan</th>
                        <th className="py-3 pr-4">Moda</th>
                        <th className="py-3 pr-4">Durasi</th>
                        <th className="py-3 pr-4">Kecepatan</th>
                        <th className="py-3 text-right">Jarak Tempuh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-teal-900/40">
                      {logPerjalananTeknisi.map((item) => (
                        <tr
                          key={item.id}
                          className="hover:bg-[#15282D]/60 transition-colors"
                        >
                          <td className="py-3.5 pr-4 whitespace-nowrap text-slate-300">
                            <div className="flex items-center gap-1.5">
                              <Calendar className="h-3.5 w-3.5 text-[#5EEAD4]" />
                              <span>
                                {item.created_at
                                  ? new Date(item.created_at).toLocaleString("id-ID", {
                                      day: "2-digit",
                                      month: "short",
                                      year: "numeric",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })
                                  : "-"}
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 pr-4 font-semibold text-white">
                            {item.rute || "Pelacakan GPS Lapangan"}
                          </td>
                          <td className="py-3.5 pr-4">
                            <span className="rounded-full border border-teal-700/60 bg-[#15282D] px-2.5 py-0.5 text-[11px] font-semibold text-[#5EEAD4]">
                              {item.mode || "Motor"}
                            </span>
                          </td>
                          <td className="py-3.5 pr-4 whitespace-nowrap text-slate-300">
                            <span className="flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-slate-400" />
                              {item.durasi || "-"}
                            </span>
                          </td>
                          <td className="py-3.5 pr-4 whitespace-nowrap text-slate-300">
                            {item.kecepatan || "-"}
                          </td>
                          <td className="py-3.5 text-right whitespace-nowrap font-extrabold text-[#5EEAD4]">
                            {Number(item.jarak_km || 0).toFixed(2)} KM
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}