# Curated Ottawa — GitHub Pages

The website lives in `public/` and is fully static, so it can be hosted on GitHub Pages. GitHub Pages cannot run server code, so event data is fetched **ahead of time** instead of on every visit:

1. A GitHub Action (`.github/workflows/pages.yml`) runs `scripts/build-events.mjs` on every push to `main`, once a day on a schedule, and on demand.
2. That script calls the event providers using API keys stored as GitHub **repository secrets**, keeps only events inside the City of Ottawa boundary, and writes `public/events.json`.
3. The Action publishes `public/` (including `events.json`) to GitHub Pages. The browser just loads `events.json`; no API keys ever reach the public site.

## Deploy to GitHub Pages

1. Create a GitHub repository and upload the extracted project files (keep the folder structure, including the hidden `.github` folder).
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. **Settings → Secrets and variables → Actions → New repository secret.** Add the keys below.
4. Open the **Actions** tab, choose **Build events and deploy to GitHub Pages**, and click **Run workflow**. When both jobs are green, your site is live at `https://<username>.github.io/<repository>/`.

All paths in the site are relative, so it works under a repository sub-path as well as on a custom domain.

## Secrets (Actions)

- `OPENWEBNINJA_API_KEY` — main event source. Its free tier is a hard 50 requests/month; the schedule is once a day (about 30 requests/month) for that reason. Edit the `cron` line in `pages.yml` to change it.
- `TICKETMASTER_API_KEY` — recommended; the only source of ticket prices.
- `EVENTBRITE_TOKEN` and `EVENTBRITE_ORG_ID` — optional; only events from an organization your token can access.
- `CITY_OF_OTTAWA_EVENTS_URL` — optional; a real City of Ottawa events dataset query endpoint (use `f=json`).

Never put keys in `public/`, the HTML/JS/CSS, or committed files.

## How fresh is the data?

Events are as fresh as the last workflow run (shown in the page footer as "updated …"). Run the workflow manually from the Actions tab to refresh immediately. Live search, filtering and sorting all happen in the browser on that snapshot. Check each provider's terms before republishing their data in a public `events.json`.

## Local development

```bash
export OPENWEBNINJA_API_KEY=your_key   # and any others
npm run build:events                   # writes public/events.json
npm start                              # serves public/ locally
```

## Ottawa-only geographic rule

The build script obtains the City of Ottawa municipal-boundary polygon from the City of Ottawa ArcGIS service and checks every event with coordinates using a point-in-polygon test. Events outside that polygon—including Gatineau—are discarded. If coordinates are unavailable, an event must explicitly identify Ottawa in its location text; locations identified as Gatineau, Quebec, or QC are rejected. If the municipal-boundary service is unavailable, the build fails (and the previous deployment stays live) and returns no events rather than risk showing events outside Ottawa.

Boundary source: City of Ottawa, City Boundary (Official Plan), ArcGIS REST layer:
https://maps.ottawa.ca/arcgis/rest/services/WatershedSubwatershed/MapServer/2

## Included API sources and limitations

- **Ticketmaster Discovery API v2** — Ottawa, Ontario search; every returned event is independently checked against the municipal boundary.
- **OpenWeb Ninja Real-Time Events Search** — search query explicitly requests events in Ottawa; every returned event is independently checked against the municipal boundary.
- **Eventbrite** — optional authorized organization-events adapter only. Broad public city-wide search requires separate Eventbrite partner/distribution access.
- **City of Ottawa Open Data** — optional adapter; requires a specific event dataset endpoint and compatible fields.
- **Government of Canada Open Data** — its CKAN search is a dataset catalogue, not an individual-events feed, so it is not used to populate event cards.

## API check

After a workflow run, open `https://<username>.github.io/<repository>/events.json` to inspect the normalized Ottawa-only data and the per-provider counts (`providers`) and warnings (`errors`).

## Before public launch

- Review provider terms, attribution requirements, API quotas, and image-use permissions.
- Add your GitHub Actions secrets and re-run the workflow.
- Test event locations near the municipal boundary and verify all excluded events, especially Gatineau listings.

## Visual design and supplied assets

The homepage and Explore Events page are laid out to follow Page 4 of the supplied Figma file. The site uses the requested `system-ui, Verdana, sans-serif` font stack, the Figma teal/navy palette, responsive layouts, and the specified button/checkbox hover states. The eight category tiles use the supplied Pixabay photography. The Ottawa flag is loaded from Wikimedia Commons. Search, marker, calendar, and home glyphs use Flaticon's UIcons bold-rounded stylesheet; Flaticon attribution links and Pixabay/Wikimedia source links are listed in the site's Data Attributions footer.

Event data is API-only. Event cards link to each event's real `url` (opening in a new tab; an event with no URL is shown as a non-clickable card), and event images come only from the API. When an API event has no image, the image area stays blank; category photographs are used only for the eight homepage category tiles. No temporary Figma asset URLs are embedded in the deployed site.

## Interface notes

- **Typography:** 18px base, Major Third (1.25) on desktop and Minor Third (1.2) on screens up to 760px wide. The scale is defined once as CSS variables (`--s-2` … `--s5`) at the top of `public/style.css`.
- **Icons:** all icons are 40x40px; the white home icon on Explore Events is 50x50px. The calendar icon is `#004890`.
- **Date picker:** the Choose Dates button opens a two-month date-range popup (single month on mobile) with presets and Apply/Cancel. The date readout beside it is plain, non-interactive text.
- **Sliders:** the Price slider maximum is the largest price among the loaded events, and the Proximity slider maximum is the largest event distance from the selected college or university.
- **Filters:** sticky sidebar on desktop; on mobile they open in a slide-out side panel via the Filters button (close with the X, the backdrop, or Escape).
