/**
 * Scoring engine voor perceelpotentieel.
 * Rule-based expertsysteem volgens de blueprint:
 * Totaal = 0.35*Planologie + 0.25*Fysiek + 0.20*Bereikbaarheid + 0.20*(Duurzaamheid - Risico)
 * Plus 4 sub-scores: Renovatie, Herbestemming, Verdichting, Selectieve sloop.
 *
 * Input-velden komen in productie uit echte geo-bronnen (zie DATA_SOURCES).
 * Dit bestand bevat GEEN netwerk-calls - het is pure scoring-logica die
 * werkt op een genormaliseerd "ParcelIndicators" object, ongeacht of dat
 * object uit demo-data of uit echte WFS-services komt.
 */

export const DATA_SOURCES = {
  zoning: "Gewestplan / RUP (Vlaamse Overheid Geoportaal WFS)",
  flood: "Overstromingsgevoelige gebieden (Waterinfo.be WFS)",
  heritage: "Inventaris Bouwkundig Erfgoed (Onroerend Erfgoed WFS / Mercator)",
  parcel: "GRB Administratief Perceel - ADP (GRB WFS, geo.api.vlaanderen.be)",
  building: "GRB Gebouw aan de grond - GBG (GRB WFS)",
  transit: "Haltes & lijnen (OSM Overpass API)",
  amenity: "Voorzieningen (OSM Overpass API)",
  core: "Kernafbakening (gemeentelijk RUP kernversterking)",
};

export const ZONING_OPTIONS = [
  { value: "woongebied", label: "Woongebied" },
  { value: "woonuitbreiding", label: "Woonuitbreidingsgebied" },
  { value: "gemengd", label: "Gemengd / kernversterkend gebied" },
  { value: "industrie", label: "Industriegebied" },
  { value: "landbouw", label: "Landbouwgebied" },
  { value: "natuur", label: "Natuurgebied" },
];

export const FLOOD_OPTIONS = [
  { value: "none", label: "Geen" },
  { value: "low", label: "Laag" },
  { value: "medium", label: "Matig" },
  { value: "high", label: "Hoog" },
];

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

function scorePlanologie(p) {
  let score = 40;
  const pos = [];
  const neg = [];

  if (p.zoning === "woongebied") {
    score += 22;
    pos.push({ code: "ZON_WOON", text: "Gelegen in woongebied", source: DATA_SOURCES.zoning });
  } else if (p.zoning === "gemengd") {
    score += 16;
    pos.push({ code: "ZON_GEMENGD", text: "Gelegen in gemengd / kernversterkend gebied", source: DATA_SOURCES.zoning });
  } else if (p.zoning === "woonuitbreiding") {
    score += 10;
    pos.push({ code: "ZON_WUG", text: "Gelegen in woonuitbreidingsgebied", source: DATA_SOURCES.zoning });
  } else if (p.zoning === "industrie") {
    neg.push({ code: "ZON_INDUSTRIE", text: "Industriebestemming: contextafhankelijk voor residentiële ontwikkeling", source: DATA_SOURCES.zoning });
  } else if (p.zoning === "landbouw" || p.zoning === "natuur") {
    score -= 30;
    neg.push({ code: "ZON_OPEN", text: "Landbouw- of natuurbestemming: sterk beperkend voor ontwikkeling", source: DATA_SOURCES.zoning });
  }

  if (p.heritage) {
    score -= 12;
    neg.push({ code: "HERITAGE_WARN", text: "Erfgoedindicatie aanwezig: beperkt ingrepen, vooral sloop", source: DATA_SOURCES.heritage });
  } else {
    pos.push({ code: "HERITAGE_NONE", text: "Geen beschermd erfgoed-signaal gevonden", source: DATA_SOURCES.heritage });
  }

  return { score: clamp(score), pos, neg };
}

function scoreFysiek(p) {
  let score = 40;
  const pos = [];
  const neg = [];

  if (p.area > 1000) {
    score += 16;
    pos.push({ code: "LOT_LARGE", text: `Groot perceel (${Math.round(p.area).toLocaleString("nl-BE")} m²)`, source: DATA_SOURCES.parcel });
  } else if (p.area < 400) {
    score -= 8;
    neg.push({ code: "LOT_SMALL", text: `Klein perceel (${Math.round(p.area).toLocaleString("nl-BE")} m²): beperkte schaal`, source: DATA_SOURCES.parcel });
  }

  if (p.isCorner) {
    score += 8;
    pos.push({ code: "CORNER", text: "Hoekligging: betere ontsluiting en ontwerpvrijheid", source: DATA_SOURCES.parcel });
  }

  if (p.width && p.width < 7) {
    score -= 10;
    neg.push({ code: "WIDTH_NARROW", text: `Smal straatfront (${p.width} m): beperkt ontwerp- en toegangsmogelijkheden`, source: DATA_SOURCES.parcel });
  }

  if (p.irregularShape) {
    score -= 6;
    neg.push({ code: "SHAPE_IRREG", text: "Onregelmatige perceelvorm", source: DATA_SOURCES.parcel });
  }

  if (p.buildingCoverage != null && p.buildingCoverage < 35) {
    score += 10;
    pos.push({ code: "UNDERUSED", text: `Bestaand volume mogelijk onderbenut (${Math.round(p.buildingCoverage)}% bebouwd)`, source: DATA_SOURCES.building });
  }

  return { score: clamp(score), pos, neg };
}

function scoreBereikbaarheid(p) {
  let score = 35;
  const pos = [];
  const neg = [];

  if (p.ptDistance != null) {
    if (p.ptDistance < 300) {
      score += 22;
      pos.push({ code: "PT_GOOD", text: `Goede OV-bereikbaarheid (halte op ${Math.round(p.ptDistance)} m)`, source: DATA_SOURCES.transit });
    } else if (p.ptDistance < 600) {
      score += 10;
      pos.push({ code: "PT_OK", text: `Redelijke OV-bereikbaarheid (halte op ${Math.round(p.ptDistance)} m)`, source: DATA_SOURCES.transit });
    } else {
      score -= 8;
      neg.push({ code: "PT_FAR", text: `OV-halte op afstand (${Math.round(p.ptDistance)} m)`, source: DATA_SOURCES.transit });
    }
  }

  if (p.amenityDistance != null && p.amenityDistance < 300) {
    score += 14;
    pos.push({ code: "AMEN_CLOSE", text: "Voorzieningen op wandelafstand", source: DATA_SOURCES.amenity });
  }

  if (p.inCore) {
    score += 16;
    pos.push({ code: "CORE_LOC", text: "Kernversterkende locatie", source: DATA_SOURCES.core });
  } else {
    neg.push({ code: "NOT_CORE", text: "Buiten kernafbakening: minder kernversterkend", source: DATA_SOURCES.core });
  }

  return { score: clamp(score), pos, neg };
}

function scoreDuurzaamheidRisico(p) {
  let score = 50;
  const pos = [];
  const neg = [];

  if (p.flood === "none") {
    score += 14;
    pos.push({ code: "FLT_LOW", text: "Geen overstromingsgevoeligheid", source: DATA_SOURCES.flood });
  } else if (p.flood === "low") {
    score += 6;
    pos.push({ code: "FLT_LOW2", text: "Lage overstromingsgevoeligheid", source: DATA_SOURCES.flood });
  } else if (p.flood === "medium") {
    score -= 14;
    neg.push({ code: "FLT_MED", text: "Matige overstromingsgevoeligheid", source: DATA_SOURCES.flood });
  } else if (p.flood === "high") {
    score -= 28;
    neg.push({ code: "FLT_HIGH", text: "Hoge overstromingsgevoeligheid: sterk risicoverhogend", source: DATA_SOURCES.flood });
  }

  if (p.inCore && p.ptDistance != null && p.ptDistance < 400) {
    score += 12;
    pos.push({ code: "SUST_CORE_PT", text: "Kernligging + goede OV: ondersteunt duurzame verdichting", source: DATA_SOURCES.core });
  }

  if (!p.inCore && p.ptDistance != null && p.ptDistance > 700) {
    score -= 10;
    neg.push({ code: "SUST_SPRAWL", text: "Auto-afhankelijke, verspreide locatie", source: DATA_SOURCES.transit });
  }

  return { score: clamp(score), pos, neg };
}

function scoreRenovatie(p, base) {
  let s = 45;
  if (p.buildingAge != null) {
    if (p.buildingAge < 1990) s += 14;
    if (p.buildingAge < 1960) s += 8;
  }
  if (p.heritage) s += 8;
  if (base.bereikbaarheid > 60) s += 10;
  if (p.flood === "high") s -= 12;
  if (p.buildingCoverage != null && p.buildingCoverage < 20) s -= 10;
  return clamp(s);
}

function scoreHerbestemming(p, base) {
  let s = 40;
  if (p.buildingCoverage != null && p.buildingCoverage > 30 && p.buildingCoverage < 70) s += 14;
  if (base.bereikbaarheid > 55) s += 12;
  if (p.zoning === "gemengd") s += 10;
  if (p.heritage) s += 6;
  if (p.zoning === "industrie") s += 8;
  if (p.buildingAge != null && p.buildingAge > 1850 && p.buildingAge < 1970) s += 6;
  return clamp(s);
}

function scoreVerdichting(p, base) {
  let s = 35;
  if (p.zoning === "woongebied" || p.zoning === "gemengd") s += 16;
  if (p.area > 1000) s += 14;
  if (p.width && p.width > 14) s += 8;
  if (p.isCorner) s += 8;
  if (p.contextDensity != null && p.contextDensity > 55) s += 10;
  if (base.bereikbaarheid > 60) s += 10;
  if (p.heritage) s -= 16;
  if (p.flood === "high") s -= 14;
  return clamp(s);
}

function scoreSloop(p, base, renovatie) {
  let s = 30;
  if (p.buildingCoverage != null && p.buildingCoverage < 25) s += 10;
  if (p.buildingAge != null && p.buildingAge > 1960 && p.buildingAge < 2000) s += 8;
  if (p.inCore) s += 10;
  if (base.bereikbaarheid > 60) s += 8;
  if (p.heritage) s -= 35;
  if (p.flood === "high" || p.flood === "medium") s -= 12;
  if (renovatie > 70) s -= 14;
  return clamp(s);
}

/**
 * Bereken de volledige score voor een perceel.
 * @param {object} p - genormaliseerde perceelindicatoren
 * @returns {object} score-resultaat met totaal, sub-scores, redenen, confidence
 */
export function computeScore(p) {
  const planologie = scorePlanologie(p);
  const fysiek = scoreFysiek(p);
  const bereikbaarheidRes = scoreBereikbaarheid(p);
  const duurzaamheid = scoreDuurzaamheidRisico(p);

  const totaal = clamp(
    0.35 * planologie.score +
      0.25 * fysiek.score +
      0.2 * bereikbaarheidRes.score +
      0.2 * duurzaamheid.score
  );

  const baseForSub = { bereikbaarheid: bereikbaarheidRes.score };
  const renovatie = scoreRenovatie(p, baseForSub);
  const herbestemming = scoreHerbestemming(p, baseForSub);
  const verdichting = scoreVerdichting(p, baseForSub);
  const sloop = scoreSloop(p, baseForSub, renovatie);

  const subScores = { renovatie, herbestemming, verdichting, sloop };
  const maxSub = Object.entries(subScores).sort((a, b) => b[1] - a[1])[0];

  const profielLabels = {
    renovatie: "Renovatiekans",
    herbestemming: "Herbestemmingskans",
    verdichting: "Verdichtingskans",
    sloop: "Sloop/nieuwbouw-kans",
  };

  let profiel = profielLabels[maxSub[0]];
  if (totaal < 40) profiel = "Laag potentieel";

  const allPos = [...planologie.pos, ...fysiek.pos, ...bereikbaarheidRes.pos, ...duurzaamheid.pos];
  const allNeg = [...planologie.neg, ...fysiek.neg, ...bereikbaarheidRes.neg, ...duurzaamheid.neg];

  let tier = "Weinig ontwikkelingspotentieel";
  if (totaal >= 90) tier = "Zeer geschikt voor projectontwikkeling";
  else if (totaal >= 75) tier = "Sterke opportuniteit";
  else if (totaal >= 60) tier = "Interessant, maar dossierafhankelijk";
  else if (totaal >= 40) tier = "Beperkt potentieel";

  let confidence = 100;
  if (p.irregularShape) confidence -= 8;
  if (p.heritage) confidence -= 5;
  if (p.flood === "medium") confidence -= 5;
  if (p.dataQuality === "incomplete") confidence -= 20;
  confidence = clamp(confidence, 40, 100);

  return {
    totaal: Math.round(totaal),
    tier,
    profiel,
    subScores: {
      renovatie: Math.round(renovatie),
      herbestemming: Math.round(herbestemming),
      verdichting: Math.round(verdichting),
      sloop: Math.round(sloop),
    },
    components: {
      planologie: Math.round(planologie.score),
      fysiek: Math.round(fysiek.score),
      bereikbaarheid: Math.round(bereikbaarheidRes.score),
      duurzaamheid: Math.round(duurzaamheid.score),
    },
    positive: allPos,
    negative: allNeg,
    confidence: Math.round(confidence),
  };
}
