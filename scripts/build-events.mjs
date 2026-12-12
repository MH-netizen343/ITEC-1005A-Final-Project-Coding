// Fetches events from every configured provider and writes public/events.json.
// Run by GitHub Actions (API keys come from repository secrets) or locally: npm run build:events
import { mkdir, writeFile } from "node:fs/promises";
import handler from "./events-core.mjs";

const response = await handler(new Request("https://local.invalid/api/events"));
const data = await response.json();

if (!response.ok) {
  console.error(`Event build failed (${response.status}):`, JSON.stringify(data.errors || data, null, 2));
  process.exit(1);
}
for (const e of data.errors || []) console.warn(`Provider warning — ${e.source}: ${e.message}`);

data.generatedAt = new Date().toISOString();
await mkdir("public", { recursive: true });
await writeFile("public/events.json", JSON.stringify(data));
console.log(`Wrote public/events.json with ${data.events.length} Ottawa events from ${data.providers.filter(p => p.ok).length} providers.`);
if (!data.events.length) console.warn("No events were returned. Check that your API keys are set.");
