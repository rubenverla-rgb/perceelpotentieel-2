import { NextResponse } from "next/server";
import { computeScore } from "../../../lib/scoring";

/**
 * POST /api/score
 * Body: ParcelIndicators object (zie lib/scoring.js)
 * Geeft het volledige score-resultaat terug: totaal, sub-scores, redenen, confidence.
 *
 * Dit als losse server-side route houden (i.p.v. alleen client-side computeScore
 * aan te roepen) heeft twee voordelen:
 * 1. Je kan dezelfde scoring later hergebruiken voor batch-verwerking (CSV-export,
 *    cron-herberekening) zonder de UI-code aan te spreken.
 * 2. De scoring-logica blijft op één plek, ook als je later besluit gevoelige
 *    gewichten niet client-side bloot te stellen.
 */
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ongeldige JSON in request body." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Verwacht een ParcelIndicators-object in de body." }, { status: 400 });
  }

  try {
    const result = computeScore(body);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: "Scoreberekening mislukt.", detail: String(err) }, { status: 500 });
  }
}
