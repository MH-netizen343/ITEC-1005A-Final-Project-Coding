// Builds public/events.json from OpenWeb Ninja.
// If the API is unavailable or returns no upcoming events, keep the previously
// published events.json so a temporary API problem cannot block a website deploy.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { collectEvents } from "./events-core.mjs";

const OUTPUT_DIR = "public";
const OUTPUT_FILE = `${OUTPUT_DIR}/events.json`;

async function readExistingEvents() {
  try {
    const raw = await readFile(OUTPUT_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.events)) return parsed;
    console.warn("Existing events.json was not in the expected format.");
  } catch {
    // No previous file is available. A valid empty file will be created below.
  }
  return null;
}

async function writeEmptyFallback(details = {}) {
  await mkdir(OUTPUT_DIR, { recursive: true });
  await writeFile(
    OUTPUT_FILE,
    JSON.stringify(
      {
        events: [],
        generatedAt: new Date().toISOString(),
        ...details,
      },
      null,
      2,
    ),
  );
}

await mkdir(OUTPUT_DIR, { recursive: true });
const existing = await readExistingEvents();

try {
  const data = await collectEvents(process.env);

  for (const error of data.errors || []) {
    console.warn(`${error.source}: ${error.message}`);
  }

  for (const provider of data.providers || []) {
    console.log(
      `${provider.name}: ${provider.ok ? "ok" : "FAILED"}, ${provider.count} upcoming events`,
    );
  }

  const providerFailed = (data.providers || []).some((provider) => !provider.ok);
  const noUpcomingEvents = !Array.isArray(data.events) || data.events.length === 0;

  // Do not replace good cached data with an error response or an empty result.
  if (providerFailed || noUpcomingEvents) {
    if (existing) {
      console.warn(
        `OpenWeb Ninja did not provide a usable event list. Keeping the existing ${existing.events.length} events.`,
      );
    } else {
      console.warn(
        "No previous events.json was available. Creating an empty events file so the website can still deploy.",
      );
      await writeEmptyFallback({
        errors: data.errors || [],
        providers: data.providers || [],
        geographicScope: data.geographicScope || "Ottawa events",
      });
    }
  } else {
    data.generatedAt = new Date().toISOString();
    await writeFile(OUTPUT_FILE, JSON.stringify(data, null, 2));
    console.log(`Updated ${OUTPUT_FILE} with ${data.events.length} upcoming events.`);
  }
} catch (error) {
  console.error(`Event refresh failed: ${error?.message || error}`);

  if (existing) {
    console.warn(
      `Keeping the existing ${existing.events.length} events. The website deployment will continue.`,
    );
  } else {
    console.warn("No cached events were available; creating an empty events file.");
    await writeEmptyFallback({
      errors: [{ source: "OpenWeb Ninja", message: String(error?.message || error) }],
    });
  }
}

// Intentionally do not exit with code 1 for API failures.
// The website's HTML, CSS, and JavaScript should still be deployed.
