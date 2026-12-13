# Curated Ottawa — GitHub Pages

This website compiles a list of events occurring in the Ottawa area, and allows users to sort through them using Category, Date, Price, and Proximity filters in order to find specific events. This site targets Ottawa's students; the location filter bases itself off of a list of Ottawa's Colleges and Universities, and the price filter allows users to set a targeted maximum price value, so they can easily browse for in-budget events.

## Codebase Structure
### .github/workflows
Contains the the pages.yml file that automatically retrieves event data using the OpenWebNinja API in order to build the site's event data file and deploy the site to GitHub Pages.
###  public
Contains the site's index.html, script.js, and style.css files.
### .scripts
Contains the site's build-events.mjs and events-core.mjs files, which runs the event-building process and save the results, and retrieve, filter, categorize, and organize the events respectively.
### package.json
Provides basic information about this project and tells Node.js which commands are available to run.

## Data sources

| Source                              | Needs                  | Notes                                                                                                  |
| ----------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------ |
| OpenWeb Ninja Real-Time Events Data | `OPENWEBNINJA_API_KEY` | "events in Ottawa, Ontario, Canada". Free plan is 50 requests/month; the daily schedule uses about 30. |

Photography: Pixabay. Icons: Flaticon. See the site footer for full attributions.
Code: This site was coded with assistance from ChatGPT and Claude.

## Known Issues and Limitations
This site's variety of events is extremely limited as a result of their being very few APIs which publicly provide data about events in the Ottawa area.

