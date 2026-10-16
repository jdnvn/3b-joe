// Build-time script: downloads the d3-celestial open data set and writes a
// compact skydata.json that the React bundle imports.
const base = "https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/";

const [starsRaw, linesRaw, consRaw, namesRaw] = await Promise.all(
  ["stars.6.json", "constellations.lines.json", "constellations.json", "starnames.json"].map(
    async (f) => (await fetch(base + f)).json(),
  ),
);

const names: Record<string, any> = namesRaw;
const r2 = (n: number) => Math.round(n * 100) / 100;

const stars = starsRaw.features
  .filter((f: any) => f.properties.mag <= 5.2)
  .map((f: any) => {
    const [ra, dec] = f.geometry.coordinates;
    const mag = f.properties.mag;
    const bv = parseFloat(f.properties.bv) || 0;
    const entry = names[String(f.id)];
    const name = mag <= 2.6 && entry ? entry.name || entry.en || "" : "";
    return [r2(ra), r2(dec), mag, r2(bv), name];
  });

const lines = linesRaw.features.map((f: any) => ({
  id: f.id,
  seg: f.geometry.coordinates.map((line: any) => line.map(([ra, dec]: number[]) => [r2(ra), r2(dec)])),
}));

const cons = consRaw.features.map((f: any) => ({
  id: f.id,
  name: f.properties.en || f.properties.name,
  ra: r2(f.geometry.coordinates[0]),
  dec: r2(f.geometry.coordinates[1]),
}));

await Bun.write("skydata.json", JSON.stringify({ stars, lines, cons }));
console.error(`skydata.json: ${stars.length} stars, ${lines.length} constellations`);
