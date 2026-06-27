import { NextResponse } from "next/server";
import { suggestAddress, geocodeAddress } from "../../../lib/geoData";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q");
  const mode = searchParams.get("mode") || "suggest"; // "suggest" | "geocode"

  if (!q || q.trim().length < 3) {
    return NextResponse.json({ error: "Geef minstens 3 karakters mee in 'q'." }, { status: 400 });
  }

  try {
    if (mode === "geocode") {
      const result = await geocodeAddress(q);
      if (!result) {
        return NextResponse.json({ error: "Geen locatie gevonden voor dit adres." }, { status: 404 });
      }
      return NextResponse.json(result);
    }

    const suggestions = await suggestAddress(q);
    return NextResponse.json({ suggestions });
  } catch (err) {
    return NextResponse.json(
      { error: "Geopunt geolocatieservice is momenteel niet bereikbaar.", detail: String(err) },
      { status: 502 }
    );
  }
}
