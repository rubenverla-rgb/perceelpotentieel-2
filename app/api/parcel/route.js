import { NextResponse } from "next/server";
import {
  fetchParcelAtPoint,
  fetchFloodRisk,
  fetchHeritageNearby,
  fetchGewestplanBestemming,
  fetchNearestTransitDistance,
  fetchNearestAmenityDistance,
  computeAreaM2,
} from "../../../lib/geoData";

/**
 * GET /api/parcel?x=...&y=...&lat=...&lon=...
 *
 * x/y = Lambert72 coordinaten (EPSG:31370) - vereist voor GRB/Waterinfo/Erfgoed WFS
 * lat/lon = WGS84 - vereist voor OSM Overpass
 *
 * Verzamelt alle indicatoren parallel uit de echte Vlaamse open-databronnen
 * en geeft een genormaliseerd ParcelIndicators-object terug, klaar voor
 * lib/scoring.js::computeScore().
 *
 * Velden die niet (betrouwbaar) uit publieke data af te leiden zijn
 * (bouwjaar, bebouwd aandeel, contextdichtheid, kernligging) worden
 * als null/redelijke default teruggegeven met een vlag in dataQuality,
 * zodat de gebruiker dit zelf kan verfijnen via het formulier.
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const x = parseFloat(searchParams.get("x"));
  const y = parseFloat(searchParams.get("y"));
  const lat = parseFloat(searchParams.get("lat"));
  const lon = parseFloat(searchParams.get("lon"));

  if ([x, y, lat, lon].some((v) => Number.isNaN(v))) {
    return NextResponse.json(
      { error: "Geef x, y (Lambert72) en lat, lon (WGS84) mee als query-parameters." },
      { status: 400 }
    );
  }

  const results = await Promise.allSettled([
    fetchParcelAtPoint(x, y),
    fetchFloodRisk(x, y),
    fetchHeritageNearby(x, y),
    fetchNearestTransitDistance(lat, lon),
    fetchNearestAmenityDistance(lat, lon),
    fetchGewestplanBestemming(x, y),
  ]);

  const [parcelRes, floodRes, heritageRes, transitRes, amenityRes, zoningRes] = results;

  const warnings = [];

  const parcelFeature = parcelRes.status === "fulfilled" ? parcelRes.value : null;
  if (parcelRes.status === "rejected") warnings.push("Perceelgeometrie (GRB) kon niet opgehaald worden.");

  const flood = floodRes.status === "fulfilled" ? floodRes.value : "none";
  if (floodRes.status === "rejected") warnings.push("Overstromingsdata kon niet opgehaald worden - aangenomen 'geen'.");

  const heritage = heritageRes.status === "fulfilled" ? heritageRes.value : { found: false, reliable: false };
  if (!heritage.reliable) warnings.push("Erfgoedlaag kon niet betrouwbaar geraadpleegd worden - controleer manueel via geoportaal.onroerenderfgoed.be.");

  const ptDistance = transitRes.status === "fulfilled" ? transitRes.value : null;
  if (transitRes.status === "rejected") warnings.push("OV-haltes (OSM) konden niet opgehaald worden.");

  const amenityDistance = amenityRes.status === "fulfilled" ? amenityRes.value : null;
  if (amenityRes.status === "rejected") warnings.push("Voorzieningen (OSM) konden niet opgehaald worden.");

  const zoningResult = zoningRes.status === "fulfilled" ? zoningRes.value : { zoning: null, reliable: false };
  if (!zoningResult.reliable) {
    warnings.push("Bestemming (gewestplan) kon niet betrouwbaar opgehaald worden.");
  } else if (zoningResult.zoning) {
    warnings.push(
      "Bestemming is afgeleid uit het GEWESTPLAN (indicatief, vaak verouderd door latere RUP's) - controleer de actuele bestemming via het Geoportaal Ruimtelijke Plannen of de gemeente."
    );
  } else {
    warnings.push("Geen gewestplan-bestemming gevonden op dit punt - vermoedelijk afgedekt door een RUP. Vul manueel aan.");
  }

  const area = parcelFeature ? computeAreaM2(parcelFeature.geometry) : null;
  const capakey = parcelFeature?.properties?.CAPAKEY || parcelFeature?.properties?.capakey || null;

  const indicators = {
    // Vlaggen "afkomstig van echte bron" vs "vereist manuele input"
    source: "live",
    capakey,
    area: area || 650, // redelijke default indien geometrie niet beschikbaar was
    width: null, // niet rechtstreeks uit ADP af te leiden zonder verdere geometrie-analyse
    isCorner: null, // vereist topologische analyse t.o.v. wegenregister - niet in v1
    irregularShape: null,
    flood,
    heritage: heritage.found,
    heritageReliable: heritage.reliable,
    ptDistance,
    amenityDistance,
    inCore: null, // vereist gemeentelijke kernafbakening - niet centraal als open WFS beschikbaar
    buildingCoverage: null,
    buildingAge: null,
    contextDensity: null,
    zoning: zoningResult.zoning, // best-effort via Gewestplan WFS - zie warnings voor betrouwbaarheid
    zoningSource: "gewestplan-indicatief",
    dataQuality: warnings.length > 2 ? "incomplete" : "partial",
    warnings,
  };

  return NextResponse.json({
    indicators,
    rawParcel: parcelFeature,
    notes:
      "Velden met waarde null kon de service niet automatisch en betrouwbaar bepalen vanuit publieke WFS-data " +
      "(bestemming, hoekligging, kernligging, bouwjaar, bebouwd aandeel). Vul deze aan via het formulier in de UI " +
      "voor een volledige score. Zie /lib/geoData.js voor uitbreidingsmogelijkheden per veld.",
  });
}
