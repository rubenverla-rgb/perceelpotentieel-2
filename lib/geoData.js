/**
 * geoData.js
 * -----------------------------------------------------------
 * Server-side koppeling met echte Vlaamse open geo-data bronnen.
 * Draait ALLEEN in API-routes (Node-omgeving), nooit in de browser,
 * omdat deze WFS-diensten meestal geen CORS-headers sturen.
 *
 * Bronnen:
 * - Geolocation API (adres -> coordinaten + perceel-ID)
 *     https://loc.geopunt.be/v4/Suggestion
 *     https://loc.geopunt.be/v4/Location
 * - GRB WFS (perceel-geometrie en -oppervlakte)
 *     https://geo.api.vlaanderen.be/GRB/wfs  (laag GRB:ADP)
 * - GRB WFS (gebouw aan de grond, voor bebouwd aandeel)
 *     https://geo.api.vlaanderen.be/GRB/wfs  (laag GRB:GBG)
 * - Overstromingsgevoelige gebieden (Waterinfo.be, ArcGIS WFS)
 *     https://inspirepub.waterinfo.be/arcgis/services/.../MapServer/WFSServer
 * - Onroerend Erfgoed (Mercator WFS)
 *     https://www.mercator.vlaanderen.be/raadpleegdienstenmercatorpubliek/wfs
 *
 * BELANGRIJK: dit zijn publieke overheidsdiensten zonder gegarandeerde
 * uptime/SLA voor productiegebruik. Bouw caching en foutafhandeling in
 * voor je dit op schaal gebruikt. Endpoints en laagnamen kunnen wijzigen -
 * controleer GetCapabilities periodiek.
 * -----------------------------------------------------------
 */

const GEOLOCATION_BASE = "https://loc.geopunt.be/v4";
const GRB_WFS = "https://geo.api.vlaanderen.be/GRB/wfs";
const FLOOD_WFS_FLUVIAL =
  "https://inspirepub.waterinfo.be/arcgis/services/informatieplicht/overstromingsgevoelige_gebieden_fluviaal/MapServer/WFSServer";
const FLOOD_WFS_PLUVIAL =
  "https://inspirepub.waterinfo.be/arcgis/services/informatieplicht/overstromingsgevoelige_gebieden_pluviaal/MapServer/WFSServer";
const HERITAGE_WFS = "https://www.mercator.vlaanderen.be/raadpleegdienstenmercatorpubliek/wfs";
// Gewestplan (vector) - publiek WFS via MercatorNet/Geopunt. Let op: het gewestplan
// is op veel plekken vervangen door recentere RUP's, en is dus indicatief, niet
// juridisch sluitend. Voor een waterdichte bestemming moet je dit combineren met
// de gewestelijke + provinciale + gemeentelijke RUP-lagen, of navragen bij de gemeente.
const GEWESTPLAN_WFS = "https://www.mercator.vlaanderen.be/raadpleegdienstenmercatorpubliek/wfs";

const FETCH_TIMEOUT_MS = 8000;

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(id);
  }
}

/**
 * Zoek adres-suggesties (autocomplete) via de Geopunt Geolocation API.
 */
export async function suggestAddress(query) {
  const url = `${GEOLOCATION_BASE}/Suggestion?q=${encodeURIComponent(query)}&c=8`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Geopunt Suggestion API gaf status ${res.status}`);
  const data = await res.json();
  return data.SuggestionResult || [];
}

/**
 * Geocodeer een adres-string naar coordinaten (Lambert72 + lat/lon) en CapaKey indien beschikbaar.
 */
export async function geocodeAddress(query) {
  const url = `${GEOLOCATION_BASE}/Location?q=${encodeURIComponent(query)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Geopunt Location API gaf status ${res.status}`);
  const data = await res.json();
  const result = (data.LocationResult || [])[0];
  if (!result) return null;
  return {
    formattedAddress: result.FormattedAddress,
    lambert72: { x: result.Location.X_Lambert72, y: result.Location.Y_Lambert72 },
    wgs84: { lat: result.Location.Lat_WGS84, lon: result.Location.Lon_WGS84 },
  };
}

/**
 * Haal het GRB-administratief perceel (GRB:ADP) op dat een gegeven
 * Lambert72-coordinaat bevat, via een WFS GetFeature met CQL_FILTER/BBOX.
 */
export async function fetchParcelAtPoint(xLambert, yLambert) {
  const buffer = 1; // meter
  const bbox = `${xLambert - buffer},${yLambert - buffer},${xLambert + buffer},${yLambert + buffer},EPSG:31370`;
  const params = new URLSearchParams({
    service: "WFS",
    version: "2.0.0",
    request: "GetFeature",
    typeNames: "GRB:ADP",
    outputFormat: "application/json",
    srsName: "EPSG:31370",
    bbox,
  });
  const url = `${GRB_WFS}?${params.toString()}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`GRB WFS (ADP) gaf status ${res.status}`);
  const data = await res.json();
  return (data.features || [])[0] || null;
}

/**
 * Haal gebouw-footprints op binnen een bounding box (voor bebouwd aandeel berekening).
 */
export async function fetchBuildingsInBbox(bboxLambert) {
  const params = new URLSearchParams({
    service: "WFS",
    version: "2.0.0",
    request: "GetFeature",
    typeNames: "GRB:GBG",
    outputFormat: "application/json",
    srsName: "EPSG:31370",
    bbox: `${bboxLambert.join(",")},EPSG:31370`,
  });
  const url = `${GRB_WFS}?${params.toString()}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`GRB WFS (GBG) gaf status ${res.status}`);
  const data = await res.json();
  return data.features || [];
}

/**
 * Check of een punt binnen een overstromingsgevoelig gebied (pluviaal of fluviaal) valt.
 * Geeft "none" | "low" | "medium" | "high" terug (vereenvoudigde classificatie
 * op basis van welke laag/lagen een hit geven).
 */
export async function fetchFloodRisk(xLambert, yLambert) {
  const buffer = 1;
  const bbox = `${xLambert - buffer},${yLambert - buffer},${xLambert + buffer},${yLambert + buffer}`;

  const checkLayer = async (wfsUrl, typeName) => {
    const params = new URLSearchParams({
      service: "WFS",
      version: "1.1.0",
      request: "GetFeature",
      typeName,
      outputFormat: "GEOJSON",
      srsName: "EPSG:31370",
      bbox: `${bbox},EPSG:31370`,
    });
    try {
      const res = await fetchWithTimeout(`${wfsUrl}?${params.toString()}`);
      if (!res.ok) return false;
      const data = await res.json();
      return (data.features || []).length > 0;
    } catch {
      return false;
    }
  };

  const [fluvial, pluvial] = await Promise.all([
    checkLayer(FLOOD_WFS_FLUVIAL, "informatieplicht:Overstromingsgevoelige_gebieden_fluviaal"),
    checkLayer(FLOOD_WFS_PLUVIAL, "informatieplicht:Overstromingsgevoelige_gebieden_pluviaal"),
  ]);

  if (fluvial && pluvial) return "high";
  if (fluvial || pluvial) return "medium";
  return "none";
}

/**
 * Check of er een beschermd of vastgesteld erfgoedobject binnen een straal van het punt ligt.
 */
export async function fetchHeritageNearby(xLambert, yLambert, radiusM = 30) {
  const bbox = [
    xLambert - radiusM,
    yLambert - radiusM,
    xLambert + radiusM,
    yLambert + radiusM,
  ].join(",");
  const params = new URLSearchParams({
    service: "WFS",
    version: "1.1.0",
    request: "GetFeature",
    typeName: "VLOERIG:aanduidingsobjecten",
    outputFormat: "json",
    srsName: "EPSG:31370",
    bbox: `${bbox},EPSG:31370`,
  });
  try {
    const res = await fetchWithTimeout(`${HERITAGE_WFS}?${params.toString()}`);
    if (!res.ok) return { found: false, reliable: false };
    const data = await res.json();
    return { found: (data.features || []).length > 0, reliable: true };
  } catch {
    // Erfgoedlaag kan onbeschikbaar zijn of een andere typeName/versie vereisen -
    // dit geeft expliciet "onbetrouwbaar" terug zodat de UI dit als
    // data-onzekerheid kan tonen in plaats van een stille foute "nee".
    return { found: false, reliable: false };
  }
}

/**
 * Best-effort bestemmingscheck via het gevectoriseerde Gewestplan.
 * BELANGRIJK: het gewestplan is een verouderd plan (laatste wijzigingen ca. 2000)
 * dat op veel plekken vervangen is door een Ruimtelijk Uitvoeringsplan (RUP).
 * Dit geeft dus een indicatieve, niet-sluitende bestemming. Voor een volledige
 * v2 zou je dit moeten combineren met de gewestelijke/provinciale/gemeentelijke
 * RUP WFS-lagen (zie metadata.omgeving.vlaanderen.be) en bij twijfel de
 * gemeentelijke dienst ruimtelijke ordening raadplegen.
 */
export async function fetchGewestplanBestemming(xLambert, yLambert) {
  const buffer = 1;
  const bbox = `${xLambert - buffer},${yLambert - buffer},${xLambert + buffer},${yLambert + buffer}`;
  const params = new URLSearchParams({
    service: "WFS",
    version: "1.1.0",
    request: "GetFeature",
    typeName: "DSI:Gwp_Vlak",
    outputFormat: "json",
    srsName: "EPSG:31370",
    bbox: `${bbox},EPSG:31370`,
  });
  try {
    const res = await fetchWithTimeout(`${GEWESTPLAN_WFS}?${params.toString()}`);
    if (!res.ok) return { zoning: null, reliable: false };
    const data = await res.json();
    const feature = (data.features || [])[0];
    if (!feature) return { zoning: null, reliable: true };

    // Vertaal de gewestplan-categorie naar onze interne zoning-waarden.
    // De exacte attribuutnaam/-codes verschillen per laagversie - controleer
    // dit tegen de actuele GetCapabilities/DescribeFeatureType voor productiegebruik.
    const raw = (feature.properties?.LBLBESTSEC || feature.properties?.bestemming || "").toLowerCase();
    let zoning = null;
    if (raw.includes("woon")) zoning = "woongebied";
    else if (raw.includes("uitbreiding")) zoning = "woonuitbreiding";
    else if (raw.includes("gemengd") || raw.includes("kern")) zoning = "gemengd";
    else if (raw.includes("industrie") || raw.includes("bedrijv")) zoning = "industrie";
    else if (raw.includes("landbouw")) zoning = "landbouw";
    else if (raw.includes("natuur") || raw.includes("groen") || raw.includes("bos")) zoning = "natuur";

    return { zoning, reliable: true, rawLabel: raw || null };
  } catch {
    return { zoning: null, reliable: false };
  }
}

/**
 * Haal OV-haltes op binnen een straal via de OSM Overpass API.
 * Retourneert de afstand (m) tot de dichtstbijzijnde halte.
 */
export async function fetchNearestTransitDistance(lat, lon, radiusM = 1000) {
  const query = `
    [out:json][timeout:10];
    (
      node["highway"="bus_stop"](around:${radiusM},${lat},${lon});
      node["railway"="tram_stop"](around:${radiusM},${lat},${lon});
      node["railway"="station"](around:${radiusM},${lat},${lon});
    );
    out body;
  `;
  const url = "https://overpass-api.de/api/interpreter";
  const res = await fetchWithTimeout(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: query,
  });
  if (!res.ok) throw new Error(`Overpass API gaf status ${res.status}`);
  const data = await res.json();
  const elements = data.elements || [];
  if (elements.length === 0) return null;

  const toRad = (d) => (d * Math.PI) / 180;
  const haversine = (lat1, lon1, lat2, lon2) => {
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const distances = elements.map((el) => haversine(lat, lon, el.lat, el.lon));
  return Math.min(...distances);
}

/**
 * Haal nabije voorzieningen (amenities) op en geef de afstand tot de dichtstbijzijnde.
 */
export async function fetchNearestAmenityDistance(lat, lon, radiusM = 1000) {
  const query = `
    [out:json][timeout:10];
    (
      node["shop"](around:${radiusM},${lat},${lon});
      node["amenity"~"school|pharmacy|supermarket|restaurant|cafe"](around:${radiusM},${lat},${lon});
    );
    out body;
  `;
  const url = "https://overpass-api.de/api/interpreter";
  const res = await fetchWithTimeout(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: query,
  });
  if (!res.ok) throw new Error(`Overpass API gaf status ${res.status}`);
  const data = await res.json();
  const elements = data.elements || [];
  if (elements.length === 0) return null;

  const toRad = (d) => (d * Math.PI) / 180;
  const haversine = (lat1, lon1, lat2, lon2) => {
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const distances = elements.map((el) => haversine(lat, lon, el.lat, el.lon));
  return Math.min(...distances);
}

/**
 * Berekent perceeloppervlakte (m2) uit een GeoJSON-geometrie in Lambert72 (meters),
 * met de Shoelace-formule. Werkt voor enkelvoudige Polygon-geometrieën.
 */
export function computeAreaM2(geometry) {
  if (!geometry || geometry.type !== "Polygon") return null;
  const ring = geometry.coordinates[0];
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area / 2);
}
