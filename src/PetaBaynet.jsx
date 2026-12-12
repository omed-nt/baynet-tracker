import React, { useState, useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Layers,
  Navigation,
  ArrowLeft,
  ExternalLink,
  MapPin,
  Copy,
  Check,
  AlertCircle,
} from "lucide-react";

const MAP_TILES = {
  default:
    import.meta.env.VITE_MAP_DEFAULT_URL ||
    "https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}",
  satellite:
    import.meta.env.VITE_MAP_SATELLITE_URL ||
    "https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}",
  hybrid:
    import.meta.env.VITE_MAP_HYBRID_URL ||
    "https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}",
  terrain:
    import.meta.env.VITE_MAP_TERRAIN_URL ||
    "https://{s}.google.com/vt/lyrs=p&x={x}&y={y}&z={z}",
  streetViewCoverage:
    "https://mts{s}.google.com/vt?pb=!1m5!1m4!1i{z}!2i{x}!3i{y}!4i256!2m8!1e2!2ssvv!4m2!1scb_client!2sapiv3!4m2!1scc!2s*211m3*211e2*212b1*213e2*211m3*211e3*212b1*213e2*211m3*211e10*212b1*213e2!3m3!3sUS!12m1!1e68!4e0",
};

const GOOGLE_SUBDOMAINS = ["mt0", "mt1", "mt2", "mt3"];
const GOOGLE_SV_SUBDOMAINS = ["0", "1", "2", "3"];
const STORAGE_KEY_JENIS_PETA = "baynet_jenis_peta";
const STORAGE_KEY_TAMPILKAN_LABEL = "baynet_tampilkan_label";

const getTileUrl = (jenis, denganLabel) => {
  if (jenis === "satellite") {
    return denganLabel ? MAP_TILES.hybrid : MAP_TILES.satellite;
  }
  if (jenis === "terrain") {
    return MAP_TILES.terrain;
  }
  return MAP_TILES.default;
};

function PegmanIcon({ className = "w-5 h-5", isDragging = false }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${className} transition-transform duration-150 ${
        isDragging ? "scale-125 -rotate-12 drop-shadow-[0_6px_10px_rgba(245,158,11,0.65)]" : ""
      }`}
      fill="none"
    >
      <circle cx="12" cy="4.5" r="2.8" fill="#F59E0B" stroke="#0D1B1E" strokeWidth="1.2" />
      <path
        d="M7.5 10.2C7.5 8.9 8.6 8 10 8H14C15.4 8 16.5 8.9 16.5 10.2V14.2C16.5 14.9 15.9 15.4 15.2 15.4H14.5V20.5C14.5 21.2 13.9 21.8 13.2 21.8H12.4V16.5H11.6V21.8H10.8C10.1 21.8 9.5 21.2 9.5 20.5V15.4H8.8C8.1 15.4 7.5 14.9 7.5 14.2V10.2Z"
        fill="#FBBF24"
        stroke="#0D1B1E"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function PetaBaynet({
  lat = -6.497291,
  lng = 107.501406,
  jalur = [],
  markersArmada = [],
  fokusPos = null,
  enableStreetView = false,
  streetViewTarget = null,
  onTutupStreetView,
  tampilkanTombolLokasi = true,
  posisiKontrolKananBawah = "bottom-7 right-3",
  onLokasiDitemukan,
  onMapReady,
  showDefaultMarker = true,
  showDefaultPolyline = true,
  children,
  className = "h-full w-full",
}) {
  const wrapperRef = useRef(null);
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const polylineRef = useRef(null);
  const tileLayerRef = useRef(null);
  const armadaLayerGroupRef = useRef(null);
  const svCoverageLayerRef = useRef(null);

  // Layer titik biru + lingkaran radius akurasi ala Share Lokasi WhatsApp
  const myLocationMarkerRef = useRef(null);
  const myLocationCircleRef = useRef(null);
  const lastFokusTsRef = useRef(fokusPos?.ts ?? null);

  const storageKeyViewport = enableStreetView
    ? "baynet_viewport_operator"
    : "baynet_viewport_teknisi";

  const bacaViewportTersimpan = () => {
    try {
      const raw = localStorage.getItem(storageKeyViewport);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        Number.isFinite(parsed?.lat) &&
        Number.isFinite(parsed?.lng) &&
        Number.isFinite(parsed?.zoom)
      ) {
        return parsed;
      }
    } catch {
      // Abaikan
    }
    return null;
  };

  const [jenisPeta, setJenisPeta] = useState(() => {
    try {
      const tersimpan = localStorage.getItem(STORAGE_KEY_JENIS_PETA);
      if (tersimpan === "default" || tersimpan === "satellite" || tersimpan === "terrain") {
        return tersimpan;
      }
    } catch {
      // Abaikan
    }
    return "default";
  });

  const [tampilkanLabel, setTampilkanLabel] = useState(() => {
    try {
      const tersimpan = localStorage.getItem(STORAGE_KEY_TAMPILKAN_LABEL);
      if (tersimpan !== null) {
        return tersimpan === "true";
      }
    } catch {
      // Abaikan
    }
    return true;
  });

  const [menuLapisanBuka, setMenuLapisanBuka] = useState(false);
  const [sedangMencariLokasi, setSedangMencariLokasi] = useState(false);
  const [sedangMengikutiLokasi, setSedangMengikutiLokasi] = useState(false);
  const [pesanErrorLokasi, setPesanErrorLokasi] = useState("");

  // State Drag & Drop Pegman + Full Overlay Street View
  const [isDraggingPegman, setIsDraggingPegman] = useState(false);
  const [dragPointerPos, setDragPointerPos] = useState(null);
  const [hoverDropInfo, setHoverDropInfo] = useState(null);
  const [streetViewData, setStreetViewData] = useState(null);
  const [svIframeLoading, setSvIframeLoading] = useState(false);
  const [koordinatTersalin, setKoordinatTersalin] = useState(false);
  const [tipPegman, setTipPegman] = useState(false);

  useEffect(() => {
    if (streetViewTarget && streetViewTarget.lat && streetViewTarget.lng) {
      setSvIframeLoading(true);
      setStreetViewData({
        lat: Number(streetViewTarget.lat),
        lng: Number(streetViewTarget.lng),
        label: streetViewTarget.label || "Lokasi Teknisi",
      });
    }
  }, [streetViewTarget]);

  // Inisialisasi Peta Leaflet dengan maxZoom: 20 agar bisa zoom-in dekat
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const viewportAwal = bacaViewportTersimpan();
    const centerAwal = viewportAwal ? [viewportAwal.lat, viewportAwal.lng] : [lat, lng];
    const zoomAwal = viewportAwal ? viewportAwal.zoom : 16;

    const map = L.map(mapContainerRef.current, {
      center: centerAwal,
      zoom: zoomAwal,
      maxZoom: 20,
      zoomSnap: 0.5,
      zoomControl: false,
    });

    const simpanViewport = () => {
      try {
        const center = map.getCenter();
        localStorage.setItem(
          storageKeyViewport,
          JSON.stringify({
            lat: Number(center.lat.toFixed(6)),
            lng: Number(center.lng.toFixed(6)),
            zoom: map.getZoom(),
          })
        );
      } catch {
        // Abaikan
      }
    };

    const hentikanAutoFollow = () => {
      setSedangMengikutiLokasi(false);
    };

    map.on("moveend", simpanViewport);
    map.on("dragstart", hentikanAutoFollow);

    armadaLayerGroupRef.current = L.layerGroup().addTo(map);

    if (showDefaultMarker) {
      const titikIcon = L.divIcon({
        className: "custom-gps-marker",
        html: `<div style="width:18px;height:18px;background:#38BDF8;border:3px solid #FFFFFF;border-radius:50%;box-shadow:0 0 0 4px rgba(56,189,248,0.35), 0 4px 10px rgba(0,0,0,0.45);"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      markerRef.current = L.marker([lat, lng], { icon: titikIcon }).addTo(map);
    }

    if (showDefaultPolyline) {
      polylineRef.current = L.polyline([], { color: "#0ea5e9", weight: 4 }).addTo(map);
    }

    mapInstanceRef.current = map;
    if (onMapReady) onMapReady(map);

    return () => {
      map.off("moveend", simpanViewport);
      map.off("dragstart", hentikanAutoFollow);
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
      myLocationMarkerRef.current = null;
      myLocationCircleRef.current = null;
    };
  }, []);

  // Terapkan & Simpan Lapisan Peta
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_JENIS_PETA, jenisPeta);
      localStorage.setItem(STORAGE_KEY_TAMPILKAN_LABEL, String(tampilkanLabel));
    } catch {
      // Abaikan
    }

    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    tileLayerRef.current = L.tileLayer(getTileUrl(jenisPeta, tampilkanLabel), {
      subdomains: GOOGLE_SUBDOMAINS,
      attribution:
        jenisPeta === "satellite"
          ? "&copy; Google Satellite"
          : jenisPeta === "terrain"
          ? "&copy; Google Terrain"
          : "&copy; Google Maps",
      maxZoom: 20,
    }).addTo(map);

    if (svCoverageLayerRef.current) {
      svCoverageLayerRef.current.bringToFront();
    }
  }, [jenisPeta, tampilkanLabel]);

  // Update posisi single tracker (Mode Teknisi)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (markerRef.current) markerRef.current.setLatLng([lat, lng]);
    if (myLocationCircleRef.current && showDefaultMarker) {
      myLocationCircleRef.current.setLatLng([lat, lng]);
    }
    if (polylineRef.current && jalur.length > 0) {
      polylineRef.current.setLatLngs(jalur);
    }
    if (sedangMengikutiLokasi && showDefaultMarker) {
      map.panTo([lat, lng], { animate: true, duration: 0.5 });
    }
  }, [lat, lng, jalur, sedangMengikutiLokasi, showDefaultMarker]);

  // Render Marker Armada Teknisi (Mode Operator)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = armadaLayerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    markersArmada.forEach((tek) => {
      if (!tek.lat || !tek.lng) return;
      const tekLat = Number(tek.lat);
      const tekLng = Number(tek.lng);
      const isAktif = tek.status === "running";
      const warnaUtama = isAktif ? "#10B981" : "#F59E0B";

      const ikonTeknisi = L.divIcon({
        className: "baynet-armada-marker",
        html: `
          <div style="position:relative;display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
            <div style="background:#0D1B1E;color:#fff;border:1.5px solid ${warnaUtama};padding:2px 7px;border-radius:999px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 4px 10px rgba(0,0,0,0.5);margin-bottom:3px;">
              ${tek.nama || "Teknisi"}
            </div>
            <div style="width:18px;height:18px;border-radius:50%;background:${warnaUtama};border:3px solid #0D1B1E;box-shadow:0 0 14px ${warnaUtama};"></div>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([tekLat, tekLng], { icon: ikonTeknisi });
      marker.bindPopup(`
        <div style="font-family:sans-serif;min-width:150px;">
          <div style="font-weight:800;font-size:13px;color:#0D1B1E;">${tek.nama || "Teknisi"}</div>
          <div style="font-size:11px;color:#475569;margin-top:2px;">${tek.divisi || "Teknisi Lapangan"}</div>
          <div style="font-size:11px;margin-top:4px;">Status: <b>${isAktif ? "AKTIF" : "STANDBY"}</b> • ${Number(tek.kecepatan || 0).toFixed(1)} KM/J</div>
          <div style="font-size:10px;color:#64748b;margin-top:4px;">Tarik ikon Pegman ke titik ini untuk Street View</div>
        </div>
      `);
      marker.addTo(layerGroup);
    });
  }, [markersArmada]);

  // Terbang ke koordinat saat kartu teknisi diklik di Operator Dashboard
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !fokusPos || !fokusPos.lat || !fokusPos.lng) return;
    if (fokusPos.ts && fokusPos.ts === lastFokusTsRef.current) return;

    lastFokusTsRef.current = fokusPos.ts ?? Date.now();
    setSedangMengikutiLokasi(false);
    map.stop();
    map.flyTo([Number(fokusPos.lat), Number(fokusPos.lng)], 18.5, {
      duration: 1.0,
    });
  }, [fokusPos]);

  // Aktifkan/Matikan Highlight Jalan Biru Google Street View saat Pegman di-drag
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (isDraggingPegman) {
      if (!svCoverageLayerRef.current) {
        svCoverageLayerRef.current = L.tileLayer(MAP_TILES.streetViewCoverage, {
          subdomains: GOOGLE_SV_SUBDOMAINS,
          opacity: 0.9,
          maxZoom: 20,
          zIndex: 450,
        }).addTo(map);
        svCoverageLayerRef.current.bringToFront();
      }
    } else {
      if (svCoverageLayerRef.current) {
        map.removeLayer(svCoverageLayerRef.current);
        svCoverageLayerRef.current = null;
      }
    }
  }, [isDraggingPegman]);

  const hitungKoordinatDariPointer = (clientX, clientY) => {
    const map = mapInstanceRef.current;
    const mapEl = mapContainerRef.current;
    if (!map || !mapEl) return null;

    const rect = mapEl.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }

    const containerPoint = L.point(clientX - rect.left, clientY - rect.top);

    let teknisiTerdekat = null;
    let jarakMinPx = 42;

    markersArmada.forEach((tek) => {
      if (!tek.lat || !tek.lng) return;
      const tekPt = map.latLngToContainerPoint([Number(tek.lat), Number(tek.lng)]);
      const dist = containerPoint.distanceTo(tekPt);
      if (dist < jarakMinPx) {
        jarakMinPx = dist;
        teknisiTerdekat = tek;
      }
    });

    if (teknisiTerdekat) {
      return {
        lat: Number(teknisiTerdekat.lat),
        lng: Number(teknisiTerdekat.lng),
        namaTeknisi: teknisiTerdekat.nama,
      };
    }

    const latlng = map.containerPointToLatLng(containerPoint);
    return {
      lat: Number(latlng.lat.toFixed(6)),
      lng: Number(latlng.lng.toFixed(6)),
      namaTeknisi: null,
    };
  };

  const handlePegmanPointerDown = (e) => {
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    let sudahBergerak = false;

    setIsDraggingPegman(true);
    setDragPointerPos({ x: startX, y: startY });
    setHoverDropInfo(hitungKoordinatDariPointer(startX, startY));

    const handlePointerMove = (moveEvent) => {
      const dx = Math.abs(moveEvent.clientX - startX);
      const dy = Math.abs(moveEvent.clientY - startY);
      if (dx > 4 || dy > 4) sudahBergerak = true;

      setDragPointerPos({ x: moveEvent.clientX, y: moveEvent.clientY });
      const info = hitungKoordinatDariPointer(moveEvent.clientX, moveEvent.clientY);
      setHoverDropInfo(info);
    };

    const handlePointerUp = (upEvent) => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("keydown", handleKeyDown);

      setIsDraggingPegman(false);
      setDragPointerPos(null);

      if (!sudahBergerak) {
        setHoverDropInfo(null);
        setTipPegman(true);
        setTimeout(() => setTipPegman(false), 3200);
        return;
      }

      const dropTarget = hitungKoordinatDariPointer(upEvent.clientX, upEvent.clientY);
      setHoverDropInfo(null);

      if (dropTarget) {
        setSvIframeLoading(true);
        setStreetViewData({
          lat: dropTarget.lat,
          lng: dropTarget.lng,
          label: dropTarget.namaTeknisi
            ? `Teknisi: ${dropTarget.namaTeknisi}`
            : "Titik Pantau Jalan",
        });
      }
    };

    const handleKeyDown = (keyEvent) => {
      if (keyEvent.key === "Escape") {
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
        window.removeEventListener("keydown", handleKeyDown);
        setIsDraggingPegman(false);
        setDragPointerPos(null);
        setHoverDropInfo(null);
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("keydown", handleKeyDown);
  };

  const tutupStreetView = () => {
    setStreetViewData(null);
    setSvIframeLoading(false);
    if (onTutupStreetView) onTutupStreetView();
  };

  const salinKoordinat = () => {
    if (!streetViewData) return;
    navigator.clipboard?.writeText(`${streetViewData.lat}, ${streetViewData.lng}`);
    setKoordinatTersalin(true);
    setTimeout(() => setKoordinatTersalin(false), 2000);
  };

  // Gambar Titik Biru + Lingkaran Radius Akurasi + Zoom Mendekat ala Share Lokasi WhatsApp
  const gambarIndikatorLokasiSaya = (map, latBaru, lngBaru, akurasiMeter) => {
    const radiusValid =
      Number.isFinite(akurasiMeter) && akurasiMeter > 0
        ? Math.min(akurasiMeter, 150)
        : 25;

    if (myLocationCircleRef.current) {
      myLocationCircleRef.current.setLatLng([latBaru, lngBaru]);
      myLocationCircleRef.current.setRadius(radiusValid);
    } else {
      myLocationCircleRef.current = L.circle([latBaru, lngBaru], {
        radius: radiusValid,
        color: "#38BDF8",
        weight: 1.5,
        opacity: 0.75,
        fillColor: "#38BDF8",
        fillOpacity: 0.16,
        interactive: false,
      }).addTo(map);
    }

    if (markerRef.current) {
      markerRef.current.setLatLng([latBaru, lngBaru]);
    } else {
      if (myLocationMarkerRef.current) {
        myLocationMarkerRef.current.setLatLng([latBaru, lngBaru]);
      } else {
        const titikSayaIcon = L.divIcon({
          className: "baynet-my-location-dot",
          html: `<div style="width:18px;height:18px;background:#38BDF8;border:3px solid #FFFFFF;border-radius:50%;box-shadow:0 0 0 5px rgba(56,189,248,0.35), 0 4px 10px rgba(0,0,0,0.45);"></div>`,
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        });
        myLocationMarkerRef.current = L.marker([latBaru, lngBaru], {
          icon: titikSayaIcon,
          zIndexOffset: 900,
        }).addTo(map);
      }
    }
  };

  const handleLokasiTerkini = () => {
    if (!navigator.geolocation) {
      setPesanErrorLokasi("Browser tidak mendukung GPS.");
      return;
    }

    setSedangMencariLokasi(true);
    setPesanErrorLokasi("");

    const terapkanLokasi = (pos) => {
      const latBaru = pos.coords.latitude;
      const lngBaru = pos.coords.longitude;
      const akurasiBaru = pos.coords.accuracy;

      setSedangMencariLokasi(false);
      setSedangMengikutiLokasi(true);
      setPesanErrorLokasi("");

      const map = mapInstanceRef.current;
      if (map) {
        gambarIndikatorLokasiSaya(map, latBaru, lngBaru, akurasiBaru);

        // Zoom mendekat otomatis ke level gedung/jalan (19) seperti Share Lock WhatsApp
        const targetZoom = akurasiBaru && akurasiBaru > 65 ? 18 : 19;
        map.invalidateSize();
        map.stop();
        map.flyTo([latBaru, lngBaru], targetZoom, {
          animate: true,
          duration: 0.85,
        });
      }

      if (onLokasiDitemukan) {
        onLokasiDitemukan(latBaru, lngBaru, akurasiBaru);
      }
    };

    const tanganiGagalTotal = (err) => {
      setSedangMencariLokasi(false);
      if (err?.code === 1) {
        setPesanErrorLokasi("Izin lokasi ditolak Chrome. Aktifkan Izin Lokasi Tepat.");
      } else {
        setPesanErrorLokasi("Sinyal lokasi gagal. Pastikan GPS & Wi-Fi HP menyala.");
      }
      setTimeout(() => setPesanErrorLokasi(""), 4500);
    };

    // Tahap 1: Satelit presisi tinggi (4.5 detik)
    navigator.geolocation.getCurrentPosition(
      terapkanLokasi,
      (err) => {
        if (err?.code === 1) {
          tanganiGagalTotal(err);
          return;
        }
        // Tahap 2: Fallback Wi-Fi/BTS Fused Location (cepat di dalam ruangan)
        navigator.geolocation.getCurrentPosition(
          terapkanLokasi,
          tanganiGagalTotal,
          { enableHighAccuracy: false, maximumAge: 10000, timeout: 6000 }
        );
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 4500 }
    );
  };

  const streetViewEmbedUrl = streetViewData
    ? `https://maps.google.com/maps?layer=c&cbll=${streetViewData.lat},${streetViewData.lng}&cbp=12,0,0,0,0&output=svembed`
    : "";

  const streetViewExternalUrl = streetViewData
    ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${streetViewData.lat},${streetViewData.lng}`
    : "";

  return (
    <div
      ref={wrapperRef}
      translate="no"
      className={`relative ${className}`}
      onClick={() => setMenuLapisanBuka(false)}
    >
      <div ref={mapContainerRef} className="h-full w-full z-0" />
      {children}

      {/* NOTIFIKASI ERROR LOKASI */}
      {pesanErrorLokasi && (
        <div className="absolute bottom-20 left-1/2 z-[600] w-[90%] max-w-xs -translate-x-1/2 rounded-xl border border-rose-500/60 bg-[#0D1B1E]/95 px-3 py-2 text-center text-[11px] font-semibold text-rose-300 shadow-xl backdrop-blur-md">
          {pesanErrorLokasi}
        </div>
      )}

      {/* INDIKATOR TARGET SAAT DRAG PEGMAN */}
      {isDraggingPegman && dragPointerPos && (
        <div
          className="pointer-events-none fixed z-[1200] -translate-x-1/2 -translate-y-full"
          style={{ left: dragPointerPos.x, top: dragPointerPos.y }}
        >
          <div className="flex flex-col items-center">
            {hoverDropInfo && (
              <div className="mb-1.5 whitespace-nowrap rounded-xl border border-amber-400/80 bg-[#0D1B1E]/95 px-2.5 py-1 text-[11px] font-bold text-amber-300 shadow-xl backdrop-blur-md">
                {hoverDropInfo.namaTeknisi ? (
                  <span>📍 Snap: {hoverDropInfo.namaTeknisi}</span>
                ) : (
                  <span>
                    {hoverDropInfo.lat.toFixed(5)}, {hoverDropInfo.lng.toFixed(5)}
                  </span>
                )}
              </div>
            )}
            <PegmanIcon className="h-9 w-9" isDragging />
            <div className="mt-0.5 h-3.5 w-3.5 rounded-full border-2 border-amber-400 bg-amber-400/30 animate-ping" />
          </div>
        </div>
      )}

      {/* BANNER INSTRUKSI SAAT DRAG PEGMAN */}
      {isDraggingPegman && (
        <div className="pointer-events-none absolute top-4 left-1/2 z-[600] -translate-x-1/2 rounded-full border border-sky-400/60 bg-[#0D1B1E]/95 px-4 py-2 text-xs font-bold text-sky-300 shadow-xl backdrop-blur-md">
          Lepaskan ikon Pegman di garis jalan biru atau marker teknisi untuk membuka Street View
        </div>
      )}

      {/* WIDGET THUMBNAIL LAPISAN (KIRI BAWAH) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute bottom-3 left-3 z-[500] flex items-end gap-2"
      >
        <button
          type="button"
          onClick={() => setMenuLapisanBuka(!menuLapisanBuka)}
          className={`relative h-14 w-14 overflow-hidden rounded-xl border-2 bg-[#d7f3e3] shadow-lg transition-all active:scale-95 ${
            menuLapisanBuka ? "border-black" : "border-white/90 hover:border-black"
          }`}
        >
          <svg viewBox="0 0 64 64" className="h-full w-full">
            <rect width="64" height="64" fill={jenisPeta === "satellite" ? "#1e293b" : "#d9f2e4"} />
            <path
              d="M0 18 L24 12 L42 28 L64 20 L64 46 L36 52 L14 38 L0 44 Z"
              fill={jenisPeta === "satellite" ? "#334155" : "#f3f4f6"}
            />
            <path d="M8 0 L16 26 L4 64" stroke="#60a5fa" strokeWidth="3.5" fill="none" />
            <path d="M0 48 Q32 34 64 40" stroke="#9ca3af" strokeWidth="3" fill="none" />
            <path
              d="M26 0 L34 64"
              stroke={jenisPeta === "satellite" ? "#cbd5e1" : "#ffffff"}
              strokeWidth="4"
              fill="none"
            />
          </svg>
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-1 pb-1 pt-3 text-white">
            <span className="text-[10px] font-bold tracking-tight">
              {menuLapisanBuka ? "Tutup" : "Lapisan"}
            </span>
          </div>
        </button>

        {menuLapisanBuka && (
          <div className="flex items-center gap-2 rounded-2xl bg-white p-2 shadow-xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setJenisPeta("default");
                setMenuLapisanBuka(false);
              }}
              className={`h-10 w-10 rounded-lg border-2 transition-all ${
                jenisPeta === "default" ? "border-sky-500" : "border-transparent"
              }`}
              title="Default"
            >
              <div className="h-full w-full bg-slate-100 rounded-sm flex items-center justify-center text-[10px] font-bold text-slate-600">
                Map
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setJenisPeta("satellite");
                setMenuLapisanBuka(false);
              }}
              className={`h-10 w-10 rounded-lg border-2 transition-all ${
                jenisPeta === "satellite" ? "border-sky-500" : "border-transparent"
              }`}
              title="Satelit"
            >
              <div className="h-full w-full bg-slate-800 rounded-sm flex items-center justify-center text-[10px] font-bold text-white">
                Sat
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setJenisPeta("terrain");
                setMenuLapisanBuka(false);
              }}
              className={`h-10 w-10 rounded-lg border-2 transition-all ${
                jenisPeta === "terrain" ? "border-sky-500" : "border-transparent"
              }`}
              title="Medan"
            >
              <div className="h-full w-full bg-slate-400 rounded-sm flex items-center justify-center text-[10px] font-bold text-white">
                Terr
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setTampilkanLabel(!tampilkanLabel);
                if (jenisPeta === "default") setJenisPeta("satellite");
              }}
              className={`h-10 w-10 rounded-lg border-2 flex items-center justify-center transition-all ${
                tampilkanLabel
                  ? "bg-sky-50 border-sky-500 text-sky-600"
                  : "bg-slate-50 border-transparent text-slate-400"
              }`}
              title="Label Jalan"
            >
              <Layers className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* KONTROL KANAN BAWAH */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute ${posisiKontrolKananBawah} z-[500] flex flex-col items-end gap-2`}
      >
        {tipPegman && (
          <div className="max-w-[210px] rounded-xl border border-amber-400/60 bg-[#0D1B1E]/95 px-3 py-2 text-right text-[11px] font-medium text-amber-200 shadow-xl backdrop-blur-md">
            Tahan & seret (drag & drop) ikon orang kuning ke jalan atau marker teknisi di peta.
          </div>
        )}

        {enableStreetView && (
          <div
            onPointerDown={handlePegmanPointerDown}
            title="Seret ke jalan atau marker teknisi untuk membuka Google Street View"
            className={`group flex cursor-grab items-center gap-2 rounded-xl border px-3 py-2 shadow-lg transition-all select-none active:cursor-grabbing ${
              isDraggingPegman
                ? "border-amber-400 bg-amber-500/20 opacity-40"
                : "border-amber-400/60 bg-[#0D1B1E]/95 text-amber-300 hover:border-amber-300 hover:bg-[#15282D]"
            }`}
          >
            <PegmanIcon className="h-5 w-5 shrink-0" />
            <span className="text-xs font-bold tracking-wide">Street View</span>
          </div>
        )}

        {tampilkanTombolLokasi && (
          <button
            type="button"
            onClick={handleLokasiTerkini}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-lg transition-all active:scale-95 ${
              sedangMengikutiLokasi
                ? "border-sky-400 bg-sky-500 text-[#0D1B1E] font-bold shadow-sky-500/30"
                : "border-[#5EEAD4]/50 bg-[#0D1B1E]/95 text-[#5EEAD4] hover:bg-[#15282D]"
            }`}
          >
            <Navigation className={`h-3.5 w-3.5 ${sedangMencariLokasi ? "animate-spin" : ""}`} />
            <span>{sedangMencariLokasi ? "Mencari..." : "Lokasi Terkini"}</span>
          </button>
        )}
      </div>

      {/* FULL OVERLAY GOOGLE STREET VIEW */}
      {streetViewData && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 z-[1000] flex flex-col bg-[#071012]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-800/70 bg-[#0D1B1E]/95 px-4 py-2.5 backdrop-blur-md">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={tutupStreetView}
                className="flex items-center gap-1.5 rounded-xl border border-[#5EEAD4]/60 bg-[#15282D] px-3.5 py-2 text-xs font-extrabold text-[#5EEAD4] shadow transition-all hover:bg-[#5EEAD4] hover:text-[#0D1B1E] active:scale-95 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Kembali ke Peta</span>
              </button>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300">
                  <MapPin className="h-3.5 w-3.5" />
                  {streetViewData.label}
                </span>

                <button
                  type="button"
                  onClick={salinKoordinat}
                  title="Salin Koordinat GPS"
                  className="hidden sm:flex items-center gap-1.5 rounded-lg border border-teal-800/70 bg-[#15282D] px-2.5 py-1 font-mono text-[11px] text-teal-200 hover:border-[#5EEAD4]"
                >
                  <span>
                    {streetViewData.lat.toFixed(6)}, {streetViewData.lng.toFixed(6)}
                  </span>
                  {koordinatTersalin ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3 text-slate-400" />
                  )}
                </button>
              </div>
            </div>

            <a
              href={streetViewExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 rounded-xl border border-sky-500/50 bg-sky-950/60 px-3 py-1.5 text-xs font-bold text-sky-300 transition-colors hover:bg-sky-900/70"
            >
              <span>Buka di Google Maps</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="relative flex-1 w-full bg-[#091315]">
            {svIframeLoading && (
              <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#071012]/80 text-xs font-semibold text-[#5EEAD4]">
                <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#5EEAD4] border-t-transparent" />
                <span>Memuat Panorama Google Street View 360°...</span>
              </div>
            )}

            <iframe
              key={`${streetViewData.lat}-${streetViewData.lng}`}
              src={streetViewEmbedUrl}
              title="Google Street View BAYNET"
              className="h-full w-full border-0"
              allowFullScreen
              loading="eager"
              referrerPolicy="no-referrer-when-downgrade"
              onLoad={() => setSvIframeLoading(false)}
            />

            <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-teal-800/80 bg-[#0D1B1E]/90 px-4 py-1.5 text-[11px] text-slate-300 shadow-lg backdrop-blur-md">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>
                Jika layar tampak gelap/kosong, titik jalan ini belum ter-cover kamera Street View.
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}