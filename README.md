# Curated Ottawa — GitHub Pages

The website lives in `public/` and is fully static. GitHub Pages cannot run server code, so events are fetched ahead of time:

1. A GitHub Action (`.github/workflows/pages.yml`) runs `scripts/build-events.mjs` on every push, once a day, and on demand.
2. The script collects events from three sources, keeps only **Ottawa** events that **have not ended yet**, and writes `public/events.json`.
3. The Action publishes `public/` to GitHub Pages. The browser loads `events.json`; search and filters run in the browser, and the page also hides anything that finished since the last build.

## Data sources

| Source                              | Needs                  | Notes                                                                                                  |
| ----------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------ |
| Ticketmaster Discovery API          | `TICKETMASTER_API_KEY` | Ottawa, Ontario, upcoming events only. Provides prices and images. Only covers Ticketmaster events.    |
| OpenWeb Ninja Real-Time Events Data | `OPENWEBNINJA_API_KEY` | "events in Ottawa, Ontario, Canada". Free plan is 50 requests/month; the daily schedule uses about 30. |

A source that is missing its key or fails is skipped and reported in the Action log; the other still publishes. The build only stops (keeping the previous site live) if neither source returns any upcoming event.

## Ottawa-only and still-attendable rules

- **Ottawa only:** an event's coordinates must fall inside the City of Ottawa boundary (from the City of Ottawa's public map service). If that service is unreachable, address text is used instead. Gatineau/Quebec events are excluded.
- **Still attendable:** an event is kept until its end time/date has passed (multi-day events stay listed until their last day), using Ottawa's time zone.

## Deploy

1. Upload the project to a **public** GitHub repository, keeping the hidden `.github/workflows/pages.yml` path.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. **Settings → Secrets and variables → Actions:** add `TICKETMASTER_API_KEY` and `OPENWEBNINJA_API_KEY`.
4. **Actions → Build events and deploy to GitHub Pages → Run workflow.** Your site is then live at `https://<username>.github.io/<repository>/`.

Never put keys in the HTML/JS/CSS or commit them. Check each provider's terms before republishing their data in a public `events.json`.

## Local development

```bash
export TICKETMASTER_API_KEY=... OPENWEBNINJA_API_KEY=...
npm run build:events   # writes public/events.json
npm start              # serves public/
```

## Interface notes

- **Typography:** 18px base; Major Third (1.25) on desktop, Minor Third (1.2) up to 760px wide (CSS variables `--s-2` … `--s5`).
- **Icons:** 40x40px; the white home icon on Explore Events is 50x50px (`fi-sr-home`); the calendar icon is `#004890`. Flaticon UIcons bold-rounded (`fi-br-*`) and solid-rounded (`fi-sr-*`) stylesheets are both linked in `index.html`.
- **Explore header:** the full Ottawa flag sits beside the navy home block (nothing is cropped or covered), with a larger "Curated Ottawa" title.
- **Date picker:** two-month range popup with presets; the date readout is non-interactive text.
- **Sliders:** price and proximity maximums come from the largest values among loaded events.
- **Filters:** sticky sidebar on desktop; slide-out panel on mobile. Proximity is greyed out until a location is chosen.

## Credits

Event data: Ticketmaster and OpenWeb Ninja. Photography: Pixabay. Icons: Flaticon. See the site footer for full attributions.
