"use client";

import { TrendingUp, AlertTriangle, Info, Sliders, MapPin, Loader2 } from "lucide-react";
import { ZONING_OPTIONS, FLOOD_OPTIONS } from "../lib/scoring";

const selectStyle = {
  width: "100%",
  padding: "8px 10px",
  border: "1px solid #D6D0C2",
  background: "#FFFEFB",
  fontFamily: "'IBM Plex Sans', sans-serif",
  fontSize: "13px",
  color: "#2A2620",
  outline: "none",
};
const inputStyle = { ...selectStyle };

function FormField({ label, children }) {
  return (
    <div style={{ marginBottom: "14px" }}>
      <label
        style={{
          display: "block",
          fontFamily: "'IBM Plex Sans', sans-serif",
          fontSize: "11px",
          color: "#8A8275",
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          marginBottom: "5px",
          fontWeight: 600,
        }}
      >
        {label}
      </label>
      {children}
    </div>
  );
}

function ScoreTier({ totaal }) {
  let label = "Weinig potentieel";
  let color = "#8A8275";
  if (totaal >= 90) {
    label = "Zeer geschikt";
    color = "#1C4D3E";
  } else if (totaal >= 75) {
    label = "Sterke opportuniteit";
    color = "#2E6B5E";
  } else if (totaal >= 60) {
    label = "Dossierafhankelijk";
    color = "#C97B4A";
  } else if (totaal >= 40) {
    label = "Beperkt";
    color = "#A8633A";
  }
  return (
    <span
      style={{
        color,
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: "11px",
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        fontWeight: 600,
      }}
    >
      {label}
    </span>
  );
}

function SubScoreBar({ label, value, max }) {
  const isMax = value === max;
  return (
    <div style={{ marginBottom: "10px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "3px" }}>
        <span
          style={{
            fontFamily: "'IBM Plex Sans', sans-serif",
            fontSize: "12.5px",
            color: isMax ? "#1C4D3E" : "#4A463E",
            fontWeight: isMax ? 700 : 500,
          }}
        >
          {label}
          {isMax && <span style={{ marginLeft: "5px", fontSize: "10px", color: "#C97B4A" }}>● leidend</span>}
        </span>
        <span
          style={{
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: "12.5px",
            color: isMax ? "#1C4D3E" : "#8A8275",
            fontWeight: 600,
          }}
        >
          {value}
        </span>
      </div>
      <div style={{ height: "6px", background: "#E8E3D8", position: "relative" }}>
        <div
          style={{
            height: "100%",
            width: `${value}%`,
            background: isMax ? "#1C4D3E" : "#9CAE9F",
            transition: "width 0.4s ease",
          }}
        />
      </div>
    </div>
  );
}

function ReasonRow({ reason, positive }) {
  return (
    <div
      style={{
        display: "flex",
        gap: "10px",
        padding: "8px 0",
        borderBottom: "1px solid #E8E3D8",
        alignItems: "flex-start",
      }}
    >
      <span
        style={{
          fontFamily: "'IBM Plex Mono', monospace",
          fontSize: "9.5px",
          color: positive ? "#2E6B5E" : "#A8633A",
          background: positive ? "#E3EDE6" : "#F3E4D8",
          padding: "2px 5px",
          whiteSpace: "nowrap",
          marginTop: "1px",
        }}
      >
        {reason.code}
      </span>
      <div style={{ flex: 1 }}>
        <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: "13px", color: "#2A2620" }}>
          {reason.text}
        </div>
        <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: "10.5px", color: "#A39C8C", marginTop: "2px" }}>
          bron: {reason.source}
        </div>
      </div>
    </div>
  );
}

export default function ScorePanel({ loading, indicators, result, warnings, address, onUpdate }) {
  if (loading) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
          minHeight: "300px",
          color: "#8A8275",
          gap: "10px",
        }}
      >
        <Loader2 size={24} className="animate-spin" />
        <div style={{ fontSize: "13px" }}>Live geo-data ophalen bij GRB, Waterinfo en OSM…</div>
      </div>
    );
  }

  if (!indicators || !result) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
          minHeight: "300px",
          color: "#A39C8C",
          textAlign: "center",
          gap: "10px",
        }}
      >
        <MapPin size={28} strokeWidth={1.3} />
        <div style={{ fontSize: "13px", maxWidth: "240px" }}>
          Zoek een adres of klik op de kaart om de score, sub-scores en onderliggende redenen op te halen.
        </div>
      </div>
    );
  }

  const max = Math.max(...Object.values(result.subScores));

  return (
    <>
      <div
        style={{
          border: "2px solid #1C4D3E",
          padding: "16px",
          position: "relative",
          background: "#FFFEFB",
          marginBottom: "18px",
        }}
      >
        <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "10.5px", color: "#8A8275", marginBottom: "4px" }}>
          {address || "Geselecteerde locatie"}
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: "10px", marginBottom: "4px" }}>
          <span style={{ fontFamily: "'Fraunces', serif", fontSize: "44px", fontWeight: 700, color: "#1C4D3E", lineHeight: 1 }}>
            {result.totaal}
          </span>
          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#8A8275" }}>/100</span>
          <span style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: "14px", fontWeight: 600, color: "#C97B4A" }}>
            {result.profiel}
          </span>
        </div>
        <ScoreTier totaal={result.totaal} />
        <div
          style={{
            display: "flex",
            gap: "14px",
            marginTop: "10px",
            fontSize: "10.5px",
            color: "#8A8275",
            fontFamily: "'IBM Plex Mono', monospace",
          }}
        >
          <span>data confidence: {result.confidence}%</span>
        </div>
      </div>

      {warnings && warnings.length > 0 && (
        <div
          style={{
            display: "flex",
            gap: "8px",
            fontSize: "11px",
            color: "#8A8275",
            background: "#F3E4D8",
            padding: "10px 12px",
            marginBottom: "18px",
            lineHeight: 1.5,
          }}
        >
          <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: "1px", color: "#A8633A" }} />
          <div>
            <div style={{ fontWeight: 600, color: "#A8633A", marginBottom: "4px" }}>Data-onzekerheden uit live ophaling</div>
            <ul style={{ margin: 0, paddingLeft: "14px" }}>
              {warnings.map((w, i) => (
                <li key={i} style={{ marginBottom: "2px" }}>
                  {w}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div style={{ marginBottom: "18px" }}>
        <div
          style={{
            fontSize: "11px",
            color: "#8A8275",
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            fontWeight: 600,
            marginBottom: "10px",
          }}
        >
          Hoofdcomponenten (gewogen)
        </div>
        {[
          ["Planologie", result.components.planologie, "35%"],
          ["Fysiek", result.components.fysiek, "25%"],
          ["Bereikbaarheid", result.components.bereikbaarheid, "20%"],
          ["Duurzaamheid − risico", result.components.duurzaamheid, "20%"],
        ].map(([label, val, weight]) => (
          <div
            key={label}
            style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px", padding: "4px 0", color: "#4A463E" }}
          >
            <span>
              {label} <span style={{ color: "#A39C8C", fontSize: "10.5px" }}>({weight})</span>
            </span>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontWeight: 600 }}>{val}</span>
          </div>
        ))}
      </div>

      <div style={{ marginBottom: "18px" }}>
        <div
          style={{
            fontSize: "11px",
            color: "#8A8275",
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            fontWeight: 600,
            marginBottom: "10px",
          }}
        >
          Sub-scores per ontwikkelspoor
        </div>
        <SubScoreBar label="Renovatie" value={result.subScores.renovatie} max={max} />
        <SubScoreBar label="Herbestemming" value={result.subScores.herbestemming} max={max} />
        <SubScoreBar label="Verdichting" value={result.subScores.verdichting} max={max} />
        <SubScoreBar label="Selectieve sloop" value={result.subScores.sloop} max={max} />
      </div>

      <div style={{ marginBottom: "18px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: 600, color: "#2E6B5E", marginBottom: "4px" }}>
          <TrendingUp size={13} /> Positieve factoren
        </div>
        {result.positive.length === 0 ? (
          <div style={{ fontSize: "12px", color: "#A39C8C", padding: "6px 0" }}>Geen significante positieve factoren gedetecteerd.</div>
        ) : (
          result.positive.slice(0, 5).map((r) => <ReasonRow key={r.code} reason={r} positive />)
        )}
      </div>

      <div style={{ marginBottom: "18px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: 600, color: "#A8633A", marginBottom: "4px" }}>
          <AlertTriangle size={13} /> Remmende factoren / onzekerheden
        </div>
        {result.negative.length === 0 ? (
          <div style={{ fontSize: "12px", color: "#A39C8C", padding: "6px 0" }}>Geen significante remmende factoren gedetecteerd.</div>
        ) : (
          result.negative.slice(0, 3).map((r) => <ReasonRow key={r.code} reason={r} positive={false} />)
        )}
      </div>

      <div
        style={{
          display: "flex",
          gap: "8px",
          fontSize: "11px",
          color: "#8A8275",
          background: "#EFEBE0",
          padding: "10px 12px",
          marginBottom: "22px",
          lineHeight: 1.5,
        }}
      >
        <Info size={13} style={{ flexShrink: 0, marginTop: "1px" }} />
        <span>
          Dit is een screeningsindicatie op basis van publieke open data, geen vergunningsgarantie of waardebepaling. Nadere
          stedenbouwkundige toets bij de gemeente aanbevolen vóór investeringsbeslissing.
        </span>
      </div>

      <div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            fontSize: "11px",
            color: "#8A8275",
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            fontWeight: 600,
            marginBottom: "10px",
          }}
        >
          <Sliders size={13} /> Velden aanvullen of corrigeren
        </div>
        <div style={{ fontSize: "11px", color: "#A39C8C", marginBottom: "12px", lineHeight: 1.5 }}>
          Sommige velden kunnen niet (betrouwbaar) automatisch via open data bepaald worden. Vul ze hier aan voor een
          volledige score.
        </div>

        <FormField label="Bestemming">
          <select style={selectStyle} value={indicators.zoning || ""} onChange={(e) => onUpdate("zoning", e.target.value)}>
            <option value="">— onbekend, kies handmatig —</option>
            {ZONING_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </FormField>

        <FormField label="Overstromingsgevoeligheid">
          <select style={selectStyle} value={indicators.flood || "none"} onChange={(e) => onUpdate("flood", e.target.value)}>
            {FLOOD_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </FormField>

        <div style={{ display: "flex", gap: "10px" }}>
          <div style={{ flex: 1 }}>
            <FormField label="Oppervlakte (m²)">
              <input
                type="number"
                style={inputStyle}
                value={Math.round(indicators.area || 0)}
                onChange={(e) => onUpdate("area", Number(e.target.value))}
              />
            </FormField>
          </div>
          <div style={{ flex: 1 }}>
            <FormField label="Straatbreedte (m)">
              <input
                type="number"
                style={inputStyle}
                value={indicators.width || ""}
                placeholder="onbekend"
                onChange={(e) => onUpdate("width", Number(e.target.value))}
              />
            </FormField>
          </div>
        </div>

        <div style={{ display: "flex", gap: "10px" }}>
          <div style={{ flex: 1 }}>
            <FormField label="Bebouwd aandeel (%)">
              <input
                type="number"
                style={inputStyle}
                value={indicators.buildingCoverage ?? ""}
                placeholder="onbekend"
                onChange={(e) => onUpdate("buildingCoverage", Number(e.target.value))}
              />
            </FormField>
          </div>
          <div style={{ flex: 1 }}>
            <FormField label="Bouwjaar gebouw">
              <input
                type="number"
                style={inputStyle}
                value={indicators.buildingAge ?? ""}
                placeholder="onbekend"
                onChange={(e) => onUpdate("buildingAge", Number(e.target.value))}
              />
            </FormField>
          </div>
        </div>

        <div style={{ display: "flex", gap: "16px", marginTop: "6px", flexWrap: "wrap" }}>
          <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
            <input type="checkbox" checked={!!indicators.isCorner} onChange={(e) => onUpdate("isCorner", e.target.checked)} />
            Hoekperceel
          </label>
          <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
            <input type="checkbox" checked={!!indicators.heritage} onChange={(e) => onUpdate("heritage", e.target.checked)} />
            Erfgoedindicatie
          </label>
          <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
            <input type="checkbox" checked={!!indicators.inCore} onChange={(e) => onUpdate("inCore", e.target.checked)} />
            Kernligging
          </label>
        </div>
      </div>
    </>
  );
}
