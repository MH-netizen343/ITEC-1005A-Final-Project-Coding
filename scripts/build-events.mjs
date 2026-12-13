// Collects events from Open Ottawa, Ticketmaster and OpenWeb Ninja and writes public/events.json.
// Run by GitHub Actions, or locally: npm run build:events
import { mkdir, writeFile } from "node:fs/promises";
import { collectEvents } from "./events-core.mjs";

const data = await collectEvents(process.env);
for (const e of data.errors) console.warn(`${e.source}: ${e.message}`);
for (const p of data.providers)
  console.log(`${p.name}: ${p.ok ? "ok" : "FAILED"}, ${p.count} upcoming events`);

if (!data.events.length) {
  console.error(
    "No upcoming Ottawa events were found, so the build stopped (the previous site stays live).",
  );
  process.exit(1);
}

data.generatedAt = new Date().toISOString();
await mkdir("public", { recursive: true });
await writeFile("public/events.json", JSON.stringify(data));
console.log(`Wrote public/events.json with ${data.events.length} upcoming events.`);
