const now = new Date();
const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();

const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(startOfDay)}&timeMax=${encodeURIComponent(endOfDay)}&singleEvents=true&orderBy=startTime`;

const res = await fetch(url);
const data = await res.json();

if (!res.ok) {
  console.error("Error:", JSON.stringify(data));
  process.exit(1);
}

const events = data.items || [];
if (events.length === 0) {
  console.log("No events today.");
} else {
  for (const event of events) {
    const start = event.start?.dateTime || event.start?.date || "all day";
    const end = event.end?.dateTime || event.end?.date || "";
    console.log(`• ${start} — ${event.summary || "(No title)"}`);
  }
}
