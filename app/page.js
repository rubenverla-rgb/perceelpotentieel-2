"use client";

import { useState, useCallback } from "react";
import dynamic from "next/dynamic";
import { Database, Layers } from "lucide-react";
import AddressSearch from "../components/AddressSearch";
import ScorePanel from "../components/ScorePanel";
import { computeScore, DATA_SOURCES } from "../lib/scoring";

// Leaflet heeft geen SSR-ondersteuning - laad de kaart enkel client-side.
const ParcelMap = dynamic(() => import("../components/ParcelMap"), { ssr: false });

export default function Home() {
  const [center, setCenter] = useState(null);
  const [marker, setMarker] = useState(null);
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [indicators, setIndicators] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [showLegend, setShowLegend] = useState(false);

  const loadParcelData = useCallback(async ({ lat, lon, x, y, address: addr }) => {
    setLoading(true);
    setCenter([lat, lon]);
    setMarker({ lat, lon });
    if (addr) setAddress(addr);

    try {
      // Als we geen Lambert72 (x,y) hebben (bv. na kaartklik), benaderen we
      // deze via een eenvoudige WGS84->Lambert72 conversie aan de hand van
      // de Geopunt reverse-geocoding call, zodat de GRB/Waterinfo WFS-calls
      // (die Lambert72 vereisen) toch correct kunnen draaien.
      let xLambert = x;
      let yLambert = y;

      if (xLambert == null || yLambert == null) {
        const res = await fetch(`/api/geocode?q=${lat},${lon}&mode=geocode`);
        if (res.ok) {
          const data = await res.json();
          if (data.lambert72) {
            xLambert = data.lambert72.x;
            yLambert = data.lambert72.y;
            if (!addr && data.formattedAddress) setAddress(data.formattedAddress);
          }
        }
      }

      if (xLambert == null || yLambert == null) {
        setWarnings(["Kon geen Lambert72-coördinaat bepalen voor dit punt - probeer een adres te zoeken in plaats van direct te klikken."]);
        setIndicators(null);
        setLoading(false);
        return;
      }

      const parcelRes = await fetch(`/api/parcel?x=${xLambert}&y=${yLambert}&lat=${lat}&lon=${lon}`);
      const parcelData = await parcelRes.json();

      if (parcelData.error) {
        setWarnings([parcelData.error]);
        setIndicators(null);
      } else {
        setIndicators(parcelData.indicators);
        setWarnings(parcelData.indicators.warnings || []);
      }
    } catch (err) {
      setWarnings(["Onverwachte fout bij het ophalen van perceeldata: " + String(err)]);
      setIndicators(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleMapClick = ({ lat, lon }) => {
    loadParcelData({ lat, lon });
  };

  const handleAddressFound = (loc) => {
    loadParcelData(loc);
  };

  const updateIndicator = (field, value) => {
    setIndicators((prev) => ({ ...prev, [field]: value }));
  };

  // Vul ontbrekende velden met redelijke defaults zodat de scoring-engine
  // altijd een antwoord kan geven, ook als sommige bronnen niet beschikbaar waren.
  const indicatorsForScoring = indicators
    ? {
        zoning: indicators.zoning || "woongebied",
        flood: indicators.flood || "none",
        area: indicators.area || 650,
        width: indicators.width || 10,
        isCorner: !!indicators.isCorner,
        irregularShape: !!indicators.irregularShape,
        heritage: !!indicators.heritage,
        ptDistance: indicators.ptDistance ?? 500,
        amenityDistance: indicators.amenityDistance ?? 400,
        inCore: !!indicators.inCore,
        buildingCoverage: indicators.buildingCoverage ?? 45,
        buildingAge: indicators.buildingAge ?? 1975,
        contextDensity: indicators.contextDensity ?? 50,
        dataQuality: indicators.dataQuality,
      }
    : null;

  const result = indicatorsForScoring ? computeScore(indicatorsForScoring) : null;

  return (
    <div style={{ minHeight: "100vh", background: "#F7F5F0" }}>
      {/* HEADER */}
      <div
        style={{
          borderBottom: "2px solid #1C4D3E",
          padding: "18px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div>
          <div
            style={{
              fontFamily: "'Fraunces', serif",
              fontSize: "22px",
              fontWeight: 700,
              color: "#1C4D3E",
              letterSpacing: "-0.01em",
            }}
          >
            Perceelpotentieel <span style={{ color: "#C97B4A" }}>Vlaanderen</span>
          </div>
          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "10.5px", color: "#8A8275", marginTop: "2px" }}>
            screening- en prioriteringstool · live data uit GRB, Waterinfo, Onroerend Erfgoed, OSM
          </div>
        </div>
        <button
          onClick={() => setShowLegend(!showLegend)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            background: "transparent",
            border: "1px solid #D6D0C2",
            padding: "7px 12px",
            fontFamily: "'IBM Plex Sans', sans-serif",
            fontSize: "12px",
            color: "#4A463E",
            cursor: "pointer",
          }}
        >
          <Database size={13} /> Databronnen
        </button>
      </div>

      {showLegend && (
        <div style={{ padding: "16px 24px", background: "#EFEBE0", borderBottom: "1px solid #D6D0C2" }}>
          <div
            style={{
              fontSize: "11px",
              color: "#8A8275",
              marginBottom: "8px",
              textTransform: "uppercase",
              letterSpacing: "0.04em",
              fontWeight: 600,
            }}
          >
            Live publieke geo-bronnen
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "6px" }}>
            {Object.entries(DATA_SOURCES).map(([key, val]) => (
              <div key={key} style={{ fontSize: "11.5px", color: "#4A463E" }}>
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: "#1C4D3E" }}>{key}</span>: {val}
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap" }}>
        {/* KAART */}
        <div style={{ flex: "1 1 560px", padding: "20px 24px", minWidth: "320px" }}>
          <div style={{ marginBottom: "12px" }}>
            <AddressSearch onLocationFound={handleAddressFound} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#4A463E", fontSize: "12.5px", marginBottom: "10px" }}>
            <Layers size={14} /> Of klik direct op de kaart om een perceel te selecteren
          </div>
          <div style={{ border: "1px solid #D6D0C2", height: "460px" }}>
            <ParcelMap center={center} marker={marker} onSelect={handleMapClick} />
          </div>
          <div style={{ fontSize: "10.5px", color: "#A39C8C", marginTop: "10px", lineHeight: 1.5 }}>
            Achtergrond: de echte GRB-basiskaart van Digitaal Vlaanderen, die perceelgrenzen toont. Bij een klik wordt
            via WFS-calls naar GRB, Waterinfo.be, het gewestplan, Onroerend Erfgoed en OpenStreetMap de werkelijke
            perceeldata opgehaald.
          </div>
        </div>

        {/* SCORE PANEEL */}
        <div style={{ flex: "1 1 420px", padding: "20px 24px", minWidth: "320px", borderLeft: "1px solid #E8E3D8" }}>
          <ScorePanel
            loading={loading}
            indicators={indicators}
            result={result}
            warnings={warnings}
            address={address}
            onUpdate={updateIndicator}
          />
        </div>
      </div>

      <div
        style={{
          borderTop: "1px solid #E8E3D8",
          padding: "14px 24px",
          fontSize: "10.5px",
          color: "#A39C8C",
          fontFamily: "'IBM Plex Mono', monospace",
        }}
      >
        v1.0 · rule-based expertsysteem · gewichten: planologie 35% · fysiek 25% · bereikbaarheid 20% · duurzaamheid−risico 20% ·
        data: Digitaal Vlaanderen, Onroerend Erfgoed, Waterinfo.be, OpenStreetMap
      </div>
    </div>
  );
}
