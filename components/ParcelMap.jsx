"use client";

import { useEffect, useRef } from "react";

/**
 * ParcelMap
 * ---------------------------------------------------------------
 * Toont een Leaflet-kaart met de echte GRB-basiskaart van Vlaanderen
 * (WMTS van Digitaal Vlaanderen) als achtergrond. Klikken op de kaart
 * geeft de coordinaten (WGS84 + Lambert72) terug aan de parent via onSelect.
 *
 * We tonen hier GEEN perceelgrenzen als losse vectorlaag (dat zou een
 * extra WMS-tile-laag vereisen die behoorlijk zwaar is om client-side
 * te renderen op elke zoom-level) - in plaats daarvan toont de GRB-
 * basiskaart zelf al de perceelgrenzen, en wordt de exacte perceel-
 * geometrie opgehaald via de WFS-call in /api/parcel zodra je klikt.
 * ---------------------------------------------------------------
 */
export default function ParcelMap({ center, marker, onSelect }) {
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const markerInstance = useRef(null);

  useEffect(() => {
    let L;
    let cancelled = false;

    async function init() {
      L = (await import("leaflet")).default;
      if (cancelled || mapInstance.current) return;

      const map = L.map(mapRef.current, {
        center: center || [50.8503, 4.3517], // Brussel als fallback
        zoom: center ? 17 : 8,
        zoomControl: true,
      });

      // GRB-basiskaart (WMTS, Digitaal Vlaanderen) - toont reeds perceelgrenzen
      L.tileLayer(
        "https://geo.api.vlaanderen.be/GRB-basiskaart/wmts/GRB-basiskaart/{z}/{y}/{x}.png",
        {
          maxZoom: 21,
          attribution: "GRB-basiskaart &copy; Digitaal Vlaanderen",
        }
      ).addTo(map);

      map.on("click", (e) => {
        onSelect && onSelect({ lat: e.latlng.lat, lon: e.latlng.lng });
      });

      mapInstance.current = map;
    }

    init();

    return () => {
      cancelled = true;
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pan naar nieuw center wanneer adres geocodeerd wordt
  useEffect(() => {
    if (mapInstance.current && center) {
      mapInstance.current.setView(center, 18);
    }
  }, [center]);

  // Marker bijwerken
  useEffect(() => {
    async function updateMarker() {
      if (!mapInstance.current) return;
      const L = (await import("leaflet")).default;

      if (markerInstance.current) {
        markerInstance.current.remove();
        markerInstance.current = null;
      }
      if (marker) {
        const icon = L.divIcon({
          className: "",
          html: `<div style="width:16px;height:16px;background:#C97B4A;border:2px solid #F7F5F0;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,0.4);"></div>`,
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        });
        markerInstance.current = L.marker([marker.lat, marker.lon], { icon }).addTo(
          mapInstance.current
        );
      }
    }
    updateMarker();
  }, [marker]);

  return <div ref={mapRef} style={{ width: "100%", height: "100%", minHeight: "420px" }} />;
}
