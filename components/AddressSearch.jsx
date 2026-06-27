"use client";

import { useState, useEffect, useRef } from "react";
import { Search, Loader2 } from "lucide-react";

export default function AddressSearch({ onLocationFound }) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}&mode=suggest`);
        const data = await res.json();
        setSuggestions(data.suggestions || []);
        setShowDropdown(true);
      } catch {
        setSuggestions([]);
      }
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [query]);

  const selectSuggestion = async (suggestionText) => {
    setQuery(suggestionText);
    setShowDropdown(false);
    setLoading(true);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(suggestionText)}&mode=geocode`);
      const data = await res.json();
      if (data.wgs84) {
        onLocationFound({
          lat: data.wgs84.lat,
          lon: data.wgs84.lon,
          x: data.lambert72.x,
          y: data.lambert72.y,
          address: data.formattedAddress,
        });
      }
    } catch (err) {
      console.error("Geocoding mislukt:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ position: "relative", width: "100%" }}>
      <div style={{ position: "relative" }}>
        <Search
          size={15}
          style={{
            position: "absolute",
            left: "10px",
            top: "50%",
            transform: "translateY(-50%)",
            color: "#8A8275",
          }}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => suggestions.length > 0 && setShowDropdown(true)}
          placeholder="Zoek een adres in Vlaanderen…"
          style={{
            width: "100%",
            padding: "10px 12px 10px 32px",
            border: "1px solid #D6D0C2",
            background: "#FFFEFB",
            fontFamily: "'IBM Plex Sans', sans-serif",
            fontSize: "13.5px",
            color: "#2A2620",
            outline: "none",
          }}
        />
        {loading && (
          <Loader2
            size={15}
            className="animate-spin"
            style={{
              position: "absolute",
              right: "10px",
              top: "50%",
              transform: "translateY(-50%)",
              color: "#1C4D3E",
            }}
          />
        )}
      </div>

      {showDropdown && suggestions.length > 0 && (
        <div
          style={{
            position: "absolute",
            top: "100%",
            left: 0,
            right: 0,
            background: "#FFFEFB",
            border: "1px solid #D6D0C2",
            borderTop: "none",
            zIndex: 1000,
            maxHeight: "220px",
            overflowY: "auto",
          }}
        >
          {suggestions.map((s, i) => (
            <div
              key={i}
              onClick={() => selectSuggestion(typeof s === "string" ? s : s.toString())}
              style={{
                padding: "8px 12px",
                fontSize: "13px",
                cursor: "pointer",
                borderBottom: i < suggestions.length - 1 ? "1px solid #E8E3D8" : "none",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#EFEBE0")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              {typeof s === "string" ? s : JSON.stringify(s)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
