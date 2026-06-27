# Perceelpotentieel Vlaanderen

Screenings- en prioriteringstool voor het ontwikkelingspotentieel van percelen
in Vlaanderen. Rule-based expertsysteem (geen black-box AI), gevoed door
**echte publieke geo-data** van de Vlaamse overheid en OpenStreetMap.

Geen waardeschatter — een uitlegbare site-selection score per perceel, met
profieltype (renovatie / herbestemming / verdichting / selectieve sloop),
positieve en remmende factoren, en bron per indicator.

## 1 — Online zetten (geen code nodig)

**Stap 1.** Maak een gratis account op [github.com](https://github.com) als je dat nog niet hebt.

**Stap 2.** Maak een nieuwe, lege repository aan (bijvoorbeeld `perceelpotentieel-vlaanderen`).

**Stap 3.** Upload alle bestanden uit deze map naar die repository. Dat kan via
de GitHub-website zelf: open de repository → "Add file" → "Upload files" →
sleep alle bestanden en mappen hierin naar het uploadvak → "Commit changes".

**Stap 4.** Ga naar [vercel.com](https://vercel.com) en maak een gratis account
aan (login kan met je GitHub-account, dat is het makkelijkst).

**Stap 5.** Klik op "Add New… → Project", kies je GitHub-repository
`perceelpotentieel-vlaanderen`, en klik op **Deploy**. Vercel herkent
automatisch dat het een Next.js-project is — je hoeft niets te configureren.

**Stap 6.** Na 1-2 minuten krijg je een live URL zoals
`https://perceelpotentieel-vlaanderen.vercel.app`. Dat is je werkende webtool,
publiek bereikbaar, gratis op het Vercel hobby-plan.

Elke keer dat je nieuwe bestanden naar GitHub uploadt, deployt Vercel
automatisch een nieuwe versie — ook zonder code te schrijven.

## 2 — Wat deze versie echt doet

- **Adres zoeken**: live autocomplete via de Geopunt Geolocation API.
- **Kaart**: de echte GRB-basiskaart van Digitaal Vlaanderen (toont al
  perceelgrenzen).
- **Klik op een perceel of zoek een adres** → de app haalt automatisch op:
  - perceelgeometrie en -oppervlakte (GRB WFS, laag `GRB:ADP`)
  - overstromingsgevoeligheid (Waterinfo.be WFS, pluviaal + fluviaal)
  - erfgoedindicatie (Onroerend Erfgoed / Mercator WFS)
  - bestemming, best-effort (Gewestplan WFS — zie beperking hieronder)
  - afstand tot OV-halte en voorzieningen (OpenStreetMap Overpass API)
- De **rule-based scoring engine** (`lib/scoring.js`) berekent hieruit:
  - een totaalscore 0–100 met tier-label
  - 4 sub-scores (renovatie / herbestemming / verdichting / sloop)
  - uitlegbare positieve en remmende factoren met reason-codes en brondatabron
- Velden die niet betrouwbaar uit open WFS-data af te leiden zijn (exacte
  hoekligging, kernafbakening, bouwjaar, bebouwd aandeel) kun je rechtstreeks
  in het paneel aanvullen — de score herberekent meteen.

## 3 — Belangrijke beperking: bestemming (Gewestplan)

Het **gewestplan** is publiek beschikbaar als WFS, maar is een verouderd
planningsinstrument (laatste herzieningen rond 2000) dat op veel plekken
vervangen is door een recenter Ruimtelijk Uitvoeringsplan (RUP). Deze app
gebruikt het gewestplan als **indicatieve** eerste inschatting van de
bestemming, met een expliciete waarschuwing in de UI. Voor een juridisch
sluitende bestemming moet je dit combineren met de gewestelijke,
provinciale én gemeentelijke RUP-lagen (zie
`metadata.omgeving.vlaanderen.be`) of navragen bij de gemeente — exact zoals
het brondocument ook aanraadt: "nadere stedenbouwkundige toets aanbevolen".

Andere indicatoren die in v1 nog niet automatisch opgehaald worden (vereisen
extra GIS-bewerkingen of zijn niet centraal als open WFS beschikbaar):
hoekligging, kernafbakening, bouwjaar van het gebouw, bebouwd aandeel,
contextdichtheid. Deze kun je manueel invullen in het paneel.

## 4 — Lokaal draaien (optioneel, als je toch met code wil werken)

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

## 5 — Projectstructuur

```
app/
  page.js                 hoofdpagina (kaart + score-paneel)
  layout.js               root layout, fonts
  globals.css             Tailwind + basisstijlen
  api/
    geocode/route.js      adres -> coordinaten (Geopunt)
    parcel/route.js       verzamelt alle live geo-indicatoren voor een punt
    score/route.js        roept de scoring-engine aan (her te gebruiken voor batch/CSV)
components/
  ParcelMap.jsx           Leaflet-kaart met GRB-basiskaart
  AddressSearch.jsx       adres-autocomplete
  ScorePanel.jsx          score, sub-scores, redenen, aanvulformulier
lib/
  scoring.js              de rule-based scoring engine (puur, geen netwerk-calls)
  geoData.js              alle echte WFS/REST-koppelingen naar Vlaamse open data
```

## 6 — Volgende stappen (zie ook het oorspronkelijke scoring-blueprint)

- RUP-lagen toevoegen naast het gewestplan voor een sluitende bestemming
- PostGIS-cache toevoegen zodat herhaalde perceel-opzoekingen niet telkens
  alle WFS-calls herhalen (snelheid + minder belasting op publieke diensten)
- Batch-screening van een volledig gebied (lijst percelen + CSV/PDF-export)
- Statbel-buurtdata voor demografische druk en contextdichtheid
