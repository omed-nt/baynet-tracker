import { supabase } from "./supabaseClient";
import HalamanPilihPeran from "./HalamanPilihPeran";
import HalamanOperator from "./HalamanOperator";
import HalamanAkun from "./HalamanAkun";
import HalamanAkumulasi from "./HalamanAkumulasi";
import PetaBaynet from "./PetaBaynet";
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  Play,
  Pause,
  Square,
  Navigation,
  MapPin,
  Footprints,
  Bike,
  Clock,
  Gauge,
  TrendingUp,
  User,
  Activity,
  LogOut,
  Fuel,
  Bell,
} from "lucide-react";

const DEFAULT_CENTER = { lat: -6.497291, lng: 107.501406 };

const SIMULATED_WAYPOINTS = [
  { lat: -6.497291, lng: 107.501406 },
  { lat: -6.496850, lng: 107.502150 },
  { lat: -6.496100, lng: 107.502800 },
  { lat: -6.495400, lng: 107.502100 },
  { lat: -6.496200, lng: 107.501100 },
  { lat: -6.497291, lng: 107.501406 },
];

// Parameter Kalibrasi Presisi GPS Real-Time
const MAX_ACCURACY_TRACKING_METERS = 30;
const MAX_ACCURACY_IDLE_METERS = 80;
const STATIC_DEADZONE_METERS = 4.5;
const MOVING_DEADZONE_METERS = 2.5;
const KONSUMSI_BBM_KM_PER_LITER = 20;
const ACTIVE_SESSION_STORAGE_KEY = "baynet_active_tracking_session";

function bacaSesiAktifTersimpan() {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || (data.status !== "running" && data.status !== "paused")) return null;
    return data;
  } catch {
    return null;
  }
}

function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function formatDuration(totalSeconds) {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, "0")).join(":");
}

export default function App() {
  const sesiPulihan = useMemo(() => bacaSesiAktifTersimpan(), []);

  const [akunSesi, setAkunSesi] = useState(() => {
    try {
      const saved =
        sessionStorage.getItem("baynet_role_session") ||
        localStorage.getItem("baynet_role_session");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [activeTab, setActiveTab] = useState("tracker");
  const [riwayatPerjalanan, setRiwayatPerjalanan] = useState(() => {
    try {
      const tersimpan = localStorage.getItem("baynet_riwayat");
      return tersimpan ? JSON.parse(tersimpan) : [];
    } catch {
      return [];
    }
  });

  const [activityMode, setActivityMode] = useState(
    sesiPulihan?.activityMode || "Pelari"
  );
  const [status, setStatus] = useState(sesiPulihan?.status || "idle");
  const [isSimulation, setIsSimulation] = useState(
    typeof sesiPulihan?.isSimulation === "boolean" ? sesiPulihan.isSimulation : true
  );

  const [distanceKm, setDistanceKm] = useState(Number(sesiPulihan?.distanceKm || 0));
  const [elapsedSeconds, setElapsedSeconds] = useState(() => {
    if (!sesiPulihan) return 0;
    const baseMs = Number(sesiPulihan.accumulatedMs || 0);
    const extraMs =
      sesiPulihan.status === "running" && sesiPulihan.lastResumeAt
        ? Math.max(0, Date.now() - sesiPulihan.lastResumeAt)
        : 0;
    return Math.floor((baseMs + extraMs) / 1000);
  });
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState(0);

  const [currentPos, setCurrentPos] = useState(
    sesiPulihan?.currentPos || DEFAULT_CENTER
  );
  const [routePath, setRoutePath] = useState(
    Array.isArray(sesiPulihan?.routePath) && sesiPulihan.routePath.length > 0
      ? sesiPulihan.routePath
      : [DEFAULT_CENTER]
  );
  const [gpsStatusText, setGpsStatusText] = useState("Simulasi GPS Aktif");
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [notifAktif, setNotifAktif] = useState(false);

  const simIndexRef = useRef(0);
  const simProgressRef = useRef(0);
  const watchIdRef = useRef(null);
  const wakeLockRef = useRef(null);

  // Ref untuk durasi akurat berbasis timestamp meskipun browser sempat di-minimize
  const accumulatedMsRef = useRef(Number(sesiPulihan?.accumulatedMs || 0));
  const lastResumeAtRef = useRef(
    sesiPulihan?.status === "running" ? sesiPulihan.lastResumeAt || Date.now() : null
  );

  const statusRef = useRef(status);
  const activityModeRef = useRef(activityMode);
  const distanceKmRef = useRef(distanceKm);
  const speedKmhRef = useRef(currentSpeedKmh);
  const isSimulationRef = useRef(isSimulation);
  const lastFilteredPosRef = useRef(
    sesiPulihan?.currentPos
      ? { ...sesiPulihan.currentPos, timestamp: Date.now() }
      : null
  );
  const hasRealGpsLockRef = useRef(Boolean(sesiPulihan && !sesiPulihan.isSimulation));
  const lastMovementTimeRef = useRef(0);
  const lastSupabaseSyncRef = useRef(0);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    activityModeRef.current = activityMode;
  }, [activityMode]);

  useEffect(() => {
    distanceKmRef.current = distanceKm;
  }, [distanceKm]);

  useEffect(() => {
    speedKmhRef.current = currentSpeedKmh;
  }, [currentSpeedKmh]);

  useEffect(() => {
    isSimulationRef.current = isSimulation;
  }, [isSimulation]);

  // Registrasi Service Worker untuk Notifikasi Pelacakan
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Abaikan jika browser membatasi SW
      });
    }
  }, []);

  // Fungsi menampilkan notifikasi "Sedang di-Track" di bilah status HP
  const tampilkanNotifikasiTracking = useCallback(
    async (statusTarget, jarakKmTarget, modeTarget) => {
      if (!("Notification" in window)) return;

      let izin = Notification.permission;
      if (izin === "default") {
        try {
          izin = await Notification.requestPermission();
        } catch {
          return;
        }
      }

      if (izin !== "granted") {
        setNotifAktif(false);
        return;
      }

      const judul =
        statusTarget === "paused"
          ? "BAYNET TRACKER • Pelacakan Dijeda"
          : "BAYNET TRACKER • Sedang Melacak Lokasi";
      const isi = `Mode ${modeTarget} • Jarak tempuh: ${Number(jarakKmTarget).toFixed(
        2
      )} KM. Ketuk untuk kembali ke aplikasi.`;

      const opsi = {
        body: isi,
        icon: "/logo-baynet.jpg",
        badge: "/logo-baynet.jpg",
        tag: "baynet-live-tracking",
        renotify: false,
        requireInteraction: true,
        silent: true,
      };

      try {
        if ("serviceWorker" in navigator) {
          const reg = await navigator.serviceWorker.ready;
          await reg.showNotification(judul, opsi);
        } else {
          new Notification(judul, opsi);
        }
        setNotifAktif(true);
      } catch {
        setNotifAktif(false);
      }
    },
    []
  );

  // Fungsi menghapus notifikasi saat pelacakan dihentikan (Stop)
  const tutupNotifikasiTracking = useCallback(async () => {
    setNotifAktif(false);
    try {
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.ready;
        const list = await reg.getNotifications({ tag: "baynet-live-tracking" });
        list.forEach((n) => n.close());
      }
    } catch {
      // Abaikan
    }
  }, []);

  // Simpan sesi aktif ke localStorage agar tidak hilang saat keluar/kembali ke Chrome
  useEffect(() => {
    if (status === "idle") {
      localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
      return;
    }

    try {
      localStorage.setItem(
        ACTIVE_SESSION_STORAGE_KEY,
        JSON.stringify({
          status,
          activityMode,
          isSimulation,
          distanceKm,
          accumulatedMs: accumulatedMsRef.current,
          lastResumeAt: lastResumeAtRef.current,
          currentPos,
          routePath: routePath.slice(-300),
        })
      );
    } catch {
      // Abaikan jika storage penuh
    }
  }, [status, activityMode, isSimulation, distanceKm, currentPos, routePath]);

  // Pulihkan notifikasi jika halaman dimuat ulang saat sesi masih berjalan
  useEffect(() => {
    if (status === "running" || status === "paused") {
      tampilkanNotifikasiTracking(status, distanceKm, activityMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Screen Wake Lock & Re-Sync GPS otomatis saat user kembali membuka Chrome
  useEffect(() => {
    let aktif = true;

    const mintaWakeLock = async () => {
      if (status !== "running" || !("wakeLock" in navigator)) return;
      try {
        wakeLockRef.current = await navigator.wakeLock.request("screen");
      } catch {
        // Abaikan
      }
    };

    const lepasWakeLock = async () => {
      if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {
          // Abaikan
        }
        wakeLockRef.current = null;
      }
    };

    if (status === "running") {
      mintaWakeLock();
    } else {
      lepasWakeLock();
    }

    const handleVisibility = () => {
      if (!aktif) return;

      if (document.visibilityState === "visible") {
        if (statusRef.current === "running") {
          mintaWakeLock();

          // Segera hitung ulang durasi akurat dari timestamp saat kembali ke Chrome
          if (lastResumeAtRef.current) {
            const totalMs =
              accumulatedMsRef.current + (Date.now() - lastResumeAtRef.current);
            setElapsedSeconds(Math.floor(totalMs / 1000));
          }

          // Paksa ambil koordinat terbaru segera setelah kembali ke aplikasi
          if (!isSimulationRef.current && "geolocation" in navigator) {
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                const { latitude, longitude, accuracy } = pos.coords;
                const accMeter =
                  typeof accuracy === "number" ? Math.round(accuracy) : null;
                if (accMeter !== null && accMeter <= MAX_ACCURACY_TRACKING_METERS) {
                  const titikSegar = {
                    lat: Number(latitude.toFixed(6)),
                    lng: Number(longitude.toFixed(6)),
                  };
                  if (lastFilteredPosRef.current) {
                    const deltaKm = calculateDistanceKm(
                      lastFilteredPosRef.current.lat,
                      lastFilteredPosRef.current.lng,
                      titikSegar.lat,
                      titikSegar.lng
                    );
                    if (deltaKm * 1000 >= MOVING_DEADZONE_METERS && deltaKm < 5) {
                      setDistanceKm((d) => d + deltaKm);
                      setRoutePath((prev) => [...prev, titikSegar]);
                    }
                  }
                  lastFilteredPosRef.current = {
                    ...titikSegar,
                    timestamp: Date.now(),
                  };
                  setCurrentPos(titikSegar);
                }
              },
              () => {},
              { enableHighAccuracy: true, maximumAge: 0, timeout: 6000 }
            );
          }

          tampilkanNotifikasiTracking(
            "running",
            distanceKmRef.current,
            activityModeRef.current
          );
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      aktif = false;
      document.removeEventListener("visibilitychange", handleVisibility);
      lepasWakeLock();
    };
  }, [status, tampilkanNotifikasiTracking]);

  // Sinkronisasi posisi GPS Teknisi ke Supabase tiap 3 detik
  useEffect(() => {
    if (!akunSesi || akunSesi.role !== "teknisi") return;

    const now = Date.now();
    const jeda = now - lastSupabaseSyncRef.current;

    const kirimPosisiLive = async () => {
      lastSupabaseSyncRef.current = Date.now();
      await supabase.from("live_tracking").upsert({
        teknisi_id: akunSesi.id,
        nama: akunSesi.nama,
        divisi: akunSesi.divisi,
        mode: activityMode,
        lat: currentPos.lat,
        lng: currentPos.lng,
        kecepatan: speedKmhRef.current,
        jarak_sesi_km: Number(distanceKmRef.current.toFixed(2)),
        status: status,
        updated_at: new Date().toISOString(),
      });
    };

    if (jeda >= 3000) {
      kirimPosisiLive();
    } else {
      const timer = setTimeout(kirimPosisiLive, 3000 - jeda);
      return () => clearTimeout(timer);
    }
  }, [akunSesi, currentPos, status, activityMode]);

  // Real Browser GPS Tracking dengan Penyesuaian Indoor/Outdoor
  useEffect(() => {
    if (isSimulation) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      lastFilteredPosRef.current = null;
      hasRealGpsLockRef.current = false;
      setGpsAccuracy(null);
      setGpsStatusText("Simulasi GPS Aktif");
      return;
    }

    if (!("geolocation" in navigator)) {
      setGpsStatusText("GPS Browser Tidak Didukung");
      return;
    }

    setGpsStatusText("Mencari Sinyal Satelit...");
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy, speed } = pos.coords;
        const now = pos.timestamp || Date.now();
        const accMeter = typeof accuracy === "number" ? Math.round(accuracy) : null;

        if (accMeter !== null) {
          setGpsAccuracy(accMeter);
        }

        // 1. Kunci titik awal jika akurasi <= 80m
        if (!hasRealGpsLockRef.current) {
          if (accMeter !== null && accMeter > MAX_ACCURACY_IDLE_METERS) {
            setGpsStatusText(`Menunggu Sinyal (±${accMeter}m)...`);
            return;
          }

          const initialCoord = {
            lat: Number(latitude.toFixed(6)),
            lng: Number(longitude.toFixed(6)),
          };
          hasRealGpsLockRef.current = true;
          lastFilteredPosRef.current = { ...initialCoord, timestamp: now };
          lastMovementTimeRef.current = now;
          setCurrentPos(initialCoord);
          if (statusRef.current === "idle") {
            setRoutePath([initialCoord]);
          }
          setGpsStatusText(
            accMeter !== null
              ? accMeter <= MAX_ACCURACY_TRACKING_METERS
                ? `GPS Terkunci (±${accMeter}m)`
                : `Lokasi Wi-Fi/GPS (±${accMeter}m)`
              : "GPS Real-Time Terkunci"
          );
          return;
        }

        // 2. Saat IDLE, izinkan pembaruan titik sampai ±80m
        if (statusRef.current !== "running") {
          if (accMeter !== null && accMeter > MAX_ACCURACY_IDLE_METERS) {
            setGpsStatusText(`Sinyal Lemah (±${accMeter}m)`);
            return;
          }

          const nextIdleCoord = {
            lat: Number(latitude.toFixed(6)),
            lng: Number(longitude.toFixed(6)),
          };
          lastFilteredPosRef.current = { ...nextIdleCoord, timestamp: now };
          setCurrentPos(nextIdleCoord);
          if (statusRef.current === "idle") {
            setRoutePath([nextIdleCoord]);
          }
          setGpsStatusText(
            accMeter !== null
              ? accMeter <= MAX_ACCURACY_TRACKING_METERS
                ? `GPS Terkunci (±${accMeter}m)`
                : `Lokasi Wi-Fi/GPS (±${accMeter}m)`
              : "GPS Real-Time Terkunci"
          );
          return;
        }

        // 3. Saat RUNNING, tolak sinyal buram > 30m
        if (accMeter !== null && accMeter > MAX_ACCURACY_TRACKING_METERS) {
          setGpsStatusText(`Sinyal Lemah (±${accMeter}m)`);
          return;
        }

        setGpsStatusText(
          accMeter !== null ? `GPS Terkunci (±${accMeter}m)` : "GPS Real-Time Terkunci"
        );

        // 4. EMA Smoothing
        const prevFiltered = lastFilteredPosRef.current || {
          lat: latitude,
          lng: longitude,
          timestamp: now,
        };
        const alpha =
          accMeter !== null && accMeter <= 8
            ? 0.7
            : accMeter !== null && accMeter <= 15
            ? 0.5
            : 0.35;

        const smoothLat = prevFiltered.lat + alpha * (latitude - prevFiltered.lat);
        const smoothLng = prevFiltered.lng + alpha * (longitude - prevFiltered.lng);

        const deltaKm = calculateDistanceKm(
          prevFiltered.lat,
          prevFiltered.lng,
          smoothLat,
          smoothLng
        );
        const deltaMeter = deltaKm * 1000;
        const deltaSec = Math.max((now - prevFiltered.timestamp) / 1000, 0.5);

        const sensorSpeedKmh =
          typeof speed === "number" && speed >= 0 ? speed * 3.6 : null;
        const calcSpeedKmh = (deltaKm / deltaSec) * 3600;
        const effectiveSpeedKmh =
          sensorSpeedKmh !== null ? sensorSpeedKmh : calcSpeedKmh;

        const maxRealisticKmh = activityModeRef.current === "Pelari" ? 32 : 140;
        if (calcSpeedKmh > maxRealisticKmh && deltaMeter > 15) {
          return;
        }

        // 5. Deadzone Anti-Drift saat diam
        const sedangBergerak =
          sensorSpeedKmh !== null
            ? sensorSpeedKmh >= 2.5
            : deltaMeter >= STATIC_DEADZONE_METERS;
        const ambangMeter = sedangBergerak
          ? MOVING_DEADZONE_METERS
          : STATIC_DEADZONE_METERS;

        if (deltaMeter < ambangMeter) {
          if (now - lastMovementTimeRef.current > 3500) {
            setCurrentSpeedKmh(0);
          }
          return;
        }

        const nextCoord = {
          lat: Number(smoothLat.toFixed(6)),
          lng: Number(smoothLng.toFixed(6)),
        };

        lastFilteredPosRef.current = { ...nextCoord, timestamp: now };
        lastMovementTimeRef.current = now;
        setCurrentPos(nextCoord);
        setDistanceKm((d) => d + deltaKm);
        setRoutePath((path) => [...path, nextCoord]);
        const finalSpeed = Number(
          Math.min(effectiveSpeedKmh, maxRealisticKmh).toFixed(1)
        );
        setCurrentSpeedKmh(finalSpeed);
      },
      (err) => {
        setGpsStatusText(`Izin GPS: ${err.message || "Ditolak"}`);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
    );

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isSimulation]);

  // Timer Akurat Berbasis Timestamp & GPS Simulation Loop
  useEffect(() => {
    if (status !== "running") {
      if (status === "idle") setCurrentSpeedKmh(0);
      return;
    }

    if (!lastResumeAtRef.current) {
      lastResumeAtRef.current = Date.now();
    }

    const interval = setInterval(() => {
      const totalMs =
        accumulatedMsRef.current + (Date.now() - lastResumeAtRef.current);
      const detikAktual = Math.floor(totalMs / 1000);
      setElapsedSeconds(detikAktual);

      // Perbarui angka jarak di notifikasi setiap 10 detik
      if (detikAktual > 0 && detikAktual % 10 === 0) {
        tampilkanNotifikasiTracking(
          "running",
          distanceKmRef.current,
          activityModeRef.current
        );
      }

      if (isSimulation) {
        const isRunner = activityMode === "Pelari";
        const minSpeed = isRunner ? 8.0 : 35.0;
        const maxSpeed = isRunner ? 12.5 : 65.0;
        const simulatedSpeed = Number(
          (minSpeed + Math.random() * (maxSpeed - minSpeed)).toFixed(1)
        );
        setCurrentSpeedKmh(simulatedSpeed);

        const stepKm = simulatedSpeed / 3600;
        setDistanceKm((d) => d + stepKm);

        const currentIdx = simIndexRef.current;
        const nextIdx = (currentIdx + 1) % SIMULATED_WAYPOINTS.length;
        const p1 = SIMULATED_WAYPOINTS[currentIdx];
        const p2 = SIMULATED_WAYPOINTS[nextIdx];
        const segmentKm = Math.max(
          calculateDistanceKm(p1.lat, p1.lng, p2.lat, p2.lng),
          0.02
        );

        simProgressRef.current += stepKm / segmentKm;
        if (simProgressRef.current >= 1) {
          simProgressRef.current = 0;
          simIndexRef.current = nextIdx;
        }

        const t = simProgressRef.current;
        const interpPos = {
          lat: Number((p1.lat + (p2.lat - p1.lat) * t).toFixed(6)),
          lng: Number((p1.lng + (p2.lng - p1.lng) * t).toFixed(6)),
        };

        setCurrentPos(interpPos);
        setRoutePath((prev) => [...prev, interpPos]);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [status, isSimulation, activityMode, tampilkanNotifikasiTracking]);

  const handleStartOrResume = () => {
    if (status === "idle") {
      setDistanceKm(0);
      setElapsedSeconds(0);
      accumulatedMsRef.current = 0;
      lastResumeAtRef.current = Date.now();
      simIndexRef.current = 0;
      simProgressRef.current = 0;

      if (isSimulation) {
        setCurrentPos(DEFAULT_CENTER);
        setRoutePath([DEFAULT_CENTER]);
      } else if (hasRealGpsLockRef.current) {
        lastFilteredPosRef.current = {
          ...currentPos,
          timestamp: Date.now(),
        };
        setRoutePath([currentPos]);
      } else {
        setRoutePath([]);
      }
      tampilkanNotifikasiTracking("running", 0, activityMode);
    } else if (status === "paused") {
      lastResumeAtRef.current = Date.now();
      tampilkanNotifikasiTracking("running", distanceKm, activityMode);
    }
    setStatus("running");
  };

  const handlePause = () => {
    if (lastResumeAtRef.current) {
      accumulatedMsRef.current += Date.now() - lastResumeAtRef.current;
      lastResumeAtRef.current = null;
    }
    setStatus("paused");
    setCurrentSpeedKmh(0);
    tampilkanNotifikasiTracking("paused", distanceKm, activityMode);
  };

  const handleStopAndSave = async () => {
    const finalTotalMs =
      accumulatedMsRef.current +
      (status === "running" && lastResumeAtRef.current
        ? Date.now() - lastResumeAtRef.current
        : 0);
    const finalElapsedSeconds = Math.max(
      elapsedSeconds,
      Math.floor(finalTotalMs / 1000)
    );

    if (distanceKm > 0) {
      const jam = String(Math.floor(finalElapsedSeconds / 3600)).padStart(2, "0");
      const menit = String(Math.floor((finalElapsedSeconds % 3600) / 60)).padStart(
        2,
        "0"
      );
      const detik = String(finalElapsedSeconds % 60).padStart(2, "0");
      const rataRataKmh =
        finalElapsedSeconds > 0
          ? ((distanceKm / finalElapsedSeconds) * 3600).toFixed(1)
          : "0.0";
      const bbmLiter =
        activityMode === "Pesepeda Motor"
          ? Number((distanceKm / KONSUMSI_BBM_KM_PER_LITER).toFixed(2))
          : 0;

      const sesiBaru = {
        id: Date.now(),
        mode: activityMode,
        waktu:
          new Date().toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
          }) + " WIB",
        rute: isSimulation
          ? "Simulasi Rute BAYNET Purwakarta"
          : "Pelacakan GPS Lapangan",
        durasi: `${jam}:${menit}:${detik}`,
        kecepatan: `${rataRataKmh} KM/J`,
        jarak: Number(distanceKm.toFixed(2)),
        jarakKm: Number(distanceKm.toFixed(2)),
        detikDurasi: finalElapsedSeconds,
        estimasiBbmLiter: bbmLiter,
      };

      setRiwayatPerjalanan((prev) => {
        const terbaru = [sesiBaru, ...prev];
        localStorage.setItem("baynet_riwayat", JSON.stringify(terbaru));
        localStorage.removeItem("baynet_reset_aktif");
        return terbaru;
      });

      if (akunSesi && akunSesi.role === "teknisi") {
        await supabase.from("riwayat_perjalanan").insert({
          id: sesiBaru.id,
          teknisi_id: akunSesi.id,
          nama_teknisi: akunSesi.nama,
          mode: sesiBaru.mode,
          rute: sesiBaru.rute,
          durasi: sesiBaru.durasi,
          durasi_detik: sesiBaru.detikDurasi,
          kecepatan: sesiBaru.kecepatan,
          jarak_km: sesiBaru.jarak,
        });
      }
    }

    accumulatedMsRef.current = 0;
    lastResumeAtRef.current = null;
    localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    await tutupNotifikasiTracking();

    setStatus("idle");
    setDistanceKm(0);
    setElapsedSeconds(0);
    setCurrentSpeedKmh(0);
    setRoutePath([currentPos]);
  };

  const secondaryMetric = useMemo(() => {
    if (activityMode === "Pelari") {
      if (currentSpeedKmh <= 0.5)
        return { label: "PACE LARI", value: "--:--", unit: "MIN/KM" };
      const paceMin = 60 / currentSpeedKmh;
      const mins = Math.floor(paceMin);
      const secs = Math.round((paceMin - mins) * 60);
      return {
        label: "PACE LARI",
        value: `${mins}:${String(secs).padStart(2, "0")}`,
        unit: "MIN/KM",
      };
    } else {
      const avg =
        elapsedSeconds > 0
          ? (distanceKm / (elapsedSeconds / 3600)).toFixed(1)
          : "0.0";
      return {
        label: "RATA-RATA",
        value: avg,
        unit: "KM/J",
      };
    }
  }, [activityMode, currentSpeedKmh, distanceKm, elapsedSeconds]);

  const estimasiBbmLiter = useMemo(() => {
    if (activityMode !== "Pesepeda Motor") return 0;
    return distanceKm / KONSUMSI_BBM_KM_PER_LITER;
  }, [activityMode, distanceKm]);

  const handleLoginSesi = (sesi) => {
    sessionStorage.setItem("baynet_role_session", JSON.stringify(sesi));
    localStorage.setItem("baynet_role_session", JSON.stringify(sesi));
    setAkunSesi(sesi);
  };

  const handleKeluarPeran = async () => {
    await tutupNotifikasiTracking();
    localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    sessionStorage.removeItem("baynet_role_session");
    localStorage.removeItem("baynet_role_session");
    setAkunSesi(null);
  };

  if (!akunSesi) {
    return <HalamanPilihPeran onLoginBerhasil={handleLoginSesi} />;
  }

  if (akunSesi.role === "operator") {
    return (
      <HalamanOperator
        akunOperator={akunSesi}
        onGantiPeran={handleKeluarPeran}
      />
    );
  }

  return (
    <div
      translate="no"
      className="min-h-screen bg-[#071012] flex justify-center text-white font-sans antialiased"
    >
      <div className="w-full max-w-md min-h-screen bg-[#0D1B1E] flex flex-col justify-between relative shadow-2xl border-x border-teal-950/60">
        {/* TOP HEADER */}
        <header className="px-4 pt-4 pb-3 flex items-center justify-between border-b border-teal-900/40 bg-[#0D1B1E]/95 backdrop-blur-md sticky top-0 z-30">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#15282D] border border-[#5EEAD4]/30 flex items-center justify-center shadow-inner">
              <Navigation className="w-4 h-4 text-[#5EEAD4]" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-wide text-white leading-tight">
                BAYNET TRACKER
              </h1>
              <p className="text-[11px] text-teal-300/70 flex items-center gap-1">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    !isSimulation &&
                    gpsAccuracy !== null &&
                    gpsAccuracy > MAX_ACCURACY_TRACKING_METERS
                      ? "bg-amber-400 animate-pulse"
                      : status === "running"
                      ? "bg-[#5EEAD4] animate-ping"
                      : "bg-emerald-400"
                  }`}
                />
                {gpsStatusText}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="px-2.5 py-1 rounded-full bg-[#15282D] border border-teal-800/60 text-[11px] font-medium text-[#5EEAD4]">
              {activityMode}
            </div>
            <button
              type="button"
              onClick={handleKeluarPeran}
              title="Ganti Peran / Keluar"
              className="p-1.5 rounded-xl bg-rose-950/40 border border-rose-500/40 text-rose-300 hover:bg-rose-900/50"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* MAIN CONTENT AREA */}
        <main className="flex-1 overflow-y-auto pb-24">
          {activeTab === "tracker" && (
            <div className="p-4 space-y-4">
              {/* Banner Indikator Notifikasi Pelacakan Aktif */}
              {status !== "idle" && (
                <div className="flex items-center justify-between rounded-xl border border-[#5EEAD4]/40 bg-[#15282D] px-3.5 py-2 text-xs">
                  <div className="flex items-center gap-2 text-[#5EEAD4] font-semibold">
                    <Bell className="w-3.5 h-3.5 animate-bounce" />
                    <span>
                      {notifAktif
                        ? "Notifikasi pelacakan aktif di bilah status"
                        : "Pelacakan aktif (sesi tersimpan otomatis)"}
                    </span>
                  </div>
                  {!notifAktif && "Notification" in window && (
                    <button
                      type="button"
                      onClick={() =>
                        tampilkanNotifikasiTracking(status, distanceKm, activityMode)
                      }
                      className="rounded-lg bg-[#5EEAD4]/20 px-2 py-0.5 text-[11px] font-bold text-[#5EEAD4] hover:bg-[#5EEAD4]/30"
                    >
                      Aktifkan Notif
                    </button>
                  )}
                </div>
              )}

              {/* TOP MAP VIEWPORT */}
              <div className="relative w-full h-72 rounded-2xl overflow-hidden bg-[#15282D] border border-teal-800/50 shadow-lg">
                <PetaBaynet
                  lat={currentPos.lat}
                  lng={currentPos.lng}
                  jalur={routePath.map((p) => [p.lat, p.lng])}
                  onLokasiDitemukan={(latBaru, lngBaru, akurasiBaru) => {
                    const titikBaru = {
                      lat: Number(latBaru.toFixed(6)),
                      lng: Number(lngBaru.toFixed(6)),
                    };
                    const accMeter =
                      typeof akurasiBaru === "number" ? Math.round(akurasiBaru) : null;

                    setIsSimulation(false);
                    hasRealGpsLockRef.current = true;
                    lastFilteredPosRef.current = {
                      ...titikBaru,
                      timestamp: Date.now(),
                    };
                    setCurrentPos(titikBaru);
                    if (accMeter !== null) {
                      setGpsAccuracy(accMeter);
                      setGpsStatusText(
                        accMeter <= MAX_ACCURACY_TRACKING_METERS
                          ? `GPS Terkunci (±${accMeter}m)`
                          : `Lokasi Wi-Fi/GPS (±${accMeter}m)`
                      );
                    }
                    if (statusRef.current === "idle") {
                      setRoutePath([titikBaru]);
                    }
                  }}
                />

                {/* TOP-LEFT OVERLAY: Mode Simulasi GPS Toggle */}
                <div className="absolute top-3 left-3 z-[500]">
                  <button
                    type="button"
                    onClick={() => setIsSimulation((prev) => !prev)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-semibold backdrop-blur-md border transition-all shadow-md ${
                      isSimulation
                        ? "bg-[#0D1B1E]/90 text-[#5EEAD4] border-[#5EEAD4]/50"
                        : "bg-[#15282D]/90 text-teal-200 border-teal-700/50"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isSimulation ? "bg-[#5EEAD4]" : "bg-amber-400"
                      }`}
                    />
                    Mode Simulasi GPS: {isSimulation ? "ON" : "OFF"}
                  </button>
                </div>

                {/* TOP-RIGHT OVERLAY: Live Coordinates Pill */}
                <div className="absolute top-3 right-3 z-[500]">
                  <div className="px-2.5 py-1.5 rounded-full bg-[#0D1B1E]/90 backdrop-blur-md border border-teal-800/70 text-[10px] font-mono text-teal-100 flex items-center gap-1.5 shadow-md">
                    <MapPin className="w-3 h-3 text-[#5EEAD4]" />
                    <span>
                      {currentPos.lat.toFixed(4)}, {currentPos.lng.toFixed(4)}
                    </span>
                  </div>
                </div>
              </div>

              {/* TELEMETRY HERO CARD */}
              <div className="rounded-2xl bg-[#15282D] border border-teal-800/50 p-4 shadow-xl space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider text-teal-300/70 font-semibold">
                      Jarak Tempuh Sesi
                    </span>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-4xl font-extrabold tracking-tight text-white tabular-nums">
                        {distanceKm.toFixed(2)}
                      </span>
                      <span className="text-sm font-bold text-[#5EEAD4]">KM</span>
                    </div>
                  </div>

                  {/* 2-Mode Toggle Pill: lari & Motor */}
                  <div
                    className={`flex items-center p-1 rounded-xl bg-[#0D1B1E] border border-teal-800/60 ${
                      status !== "idle" ? "opacity-60 pointer-events-none" : ""
                    }`}
                  >
                    <button
                      type="button"
                      disabled={status !== "idle"}
                      onClick={() => setActivityMode("Pelari")}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                        activityMode === "Pelari"
                          ? "bg-[#5EEAD4] text-[#0D1B1E] shadow"
                          : "text-teal-200/75 hover:text-white"
                      }`}
                    >
                      <Footprints className="w-3.5 h-3.5" />
                      <span>lari</span>
                    </button>

                    <button
                      type="button"
                      disabled={status !== "idle"}
                      onClick={() => setActivityMode("Pesepeda Motor")}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                        activityMode === "Pesepeda Motor"
                          ? "bg-[#5EEAD4] text-[#0D1B1E] shadow"
                          : "text-teal-200/75 hover:text-white"
                      }`}
                    >
                      <Bike className="w-3.5 h-3.5" />
                      <span>Motor</span>
                    </button>
                  </div>
                </div>

                {/* Telemetry Sub-Metrics Grid */}
                <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-teal-800/40">
                  <div className="bg-[#0D1B1E]/70 rounded-xl p-2.5 border border-teal-900/50">
                    <div className="flex items-center gap-1 text-[10px] text-teal-300/70 font-medium">
                      <Clock className="w-3 h-3 text-[#5EEAD4]" />
                      <span>DURASI</span>
                    </div>
                    <p className="text-sm font-bold text-white mt-1 tabular-nums">
                      {formatDuration(elapsedSeconds)}
                    </p>
                  </div>

                  <div className="bg-[#0D1B1E]/70 rounded-xl p-2.5 border border-teal-900/50">
                    <div className="flex items-center gap-1 text-[10px] text-teal-300/70 font-medium">
                      <Gauge className="w-3 h-3 text-[#5EEAD4]" />
                      <span>KECEPATAN</span>
                    </div>
                    <p className="text-sm font-bold text-white mt-1 tabular-nums">
                      {currentSpeedKmh.toFixed(1)}{" "}
                      <span className="text-[10px] font-normal text-teal-300/70">
                        KM/J
                      </span>
                    </p>
                  </div>

                  <div className="bg-[#0D1B1E]/70 rounded-xl p-2.5 border border-teal-900/50">
                    <div className="flex items-center gap-1 text-[10px] text-teal-300/70 font-medium">
                      <Activity className="w-3 h-3 text-[#5EEAD4]" />
                      <span>{secondaryMetric.label}</span>
                    </div>
                    <p className="text-sm font-bold text-white mt-1 tabular-nums">
                      {secondaryMetric.value}{" "}
                      <span className="text-[10px] font-normal text-teal-300/70">
                        {secondaryMetric.unit}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Estimasi Konsumsi Bensin Khusus Mode Motor (1 Liter / 20 KM) */}
                {activityMode === "Pesepeda Motor" && (
                  <div className="flex items-center justify-between rounded-xl bg-[#0D1B1E]/80 border border-amber-500/30 px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-400/30 flex items-center justify-center">
                        <Fuel className="w-3.5 h-3.5 text-amber-400" />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-amber-300 leading-tight">
                          Estimasi Bensin
                        </p>
                        <p className="text-[10px] text-teal-300/70">
                          Rasio 1 Liter / {KONSUMSI_BBM_KM_PER_LITER} KM
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-extrabold text-white tabular-nums">
                        {estimasiBbmLiter.toFixed(2)}
                      </span>{" "}
                      <span className="text-[11px] font-bold text-amber-400">
                        LITER
                      </span>
                    </div>
                  </div>
                )}

                {/* PLAY / PAUSE / STOP BUTTON CONTROLS */}
                <div className="flex items-center gap-3 pt-1">
                  {status !== "running" ? (
                    <button
                      type="button"
                      onClick={handleStartOrResume}
                      className="flex-1 py-3 rounded-xl bg-[#5EEAD4] hover:bg-[#4ad8c2] text-[#0D1B1E] font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#5EEAD4]/20 transition-all active:scale-[0.99]"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>
                        {status === "paused" ? "Lanjutkan" : "Mulai Pelacakan"}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handlePause}
                      className="flex-1 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0D1B1E] font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-all active:scale-[0.99]"
                    >
                      <Pause className="w-4 h-4 fill-current" />
                      <span>Jeda</span>
                    </button>
                  )}

                  {status !== "idle" && (
                    <button
                      type="button"
                      onClick={handleStopAndSave}
                      className="px-4 py-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 font-bold text-sm flex items-center justify-center gap-1.5 transition-all"
                    >
                      <Square className="w-4 h-4 fill-current" />
                      <span>Stop</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "akumulasi" && <HalamanAkumulasi />}

          {activeTab === "akun" && (
            <div className="p-4">
              <HalamanAkun
                riwayatSesi={riwayatPerjalanan}
                onResetRiwayat={() => {
                  setRiwayatPerjalanan([]);
                  localStorage.setItem("baynet_riwayat", JSON.stringify([]));
                  localStorage.setItem("baynet_reset_aktif", "true");
                }}
                onUbahModaDefault={(modaBaru) => setActivityMode(modaBaru)}
              />
            </div>
          )}
        </main>

        {/* BOTTOM NAVIGATION BAR */}
        <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-teal-800/50 bg-[#0D1B1E]/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-md items-center justify-around py-2.5">
            <button
              type="button"
              onClick={() => setActiveTab("tracker")}
              className={`flex flex-col items-center gap-1 px-4 py-1 text-xs font-semibold transition-all ${
                activeTab === "tracker"
                  ? "text-[#5EEAD4]"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Navigation className="h-5 w-5" />
              <span>Tracker</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("akumulasi")}
              className={`flex flex-col items-center gap-1 px-4 py-1 text-xs font-semibold transition-all ${
                activeTab === "akumulasi"
                  ? "text-[#5EEAD4]"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <TrendingUp className="h-5 w-5" />
              <span>Akumulasi</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("akun")}
              className={`flex flex-col items-center gap-1 px-4 py-1 text-xs font-semibold transition-all ${
                activeTab === "akun"
                  ? "text-[#5EEAD4]"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <User className="h-5 w-5" />
              <span>Akun</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}