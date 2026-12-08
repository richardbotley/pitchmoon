# Pitch Moon

Pitch Moon is a festive gift that gives someone a gentle push to begin a small business or a hobby they love. A giver enters the recipient's name, the idea, and a short note. The app turns one of four starter pages into a one-page preview. The recipient opens a private link, unwraps the gift, and can deploy that page into their own account. They can buy a domain there when they are ready. Pitch Moon does not take payment.

## Local setup

Install Node 22, then:

```bash
npm install
cp .env.example .env
npm run dev
```

Open the URL printed by Vite, usually `http://localhost:8888`. Set `SITE_URL` in `.env` to that same origin, including the port, so the gift link matches the page you are on. Restart after changing `.env`.

Create a gift, copy the link, open it, and choose Unwrap. The preview is the personalised starter. The Deploy to Netlify button appears when `DEPLOY_REPOSITORY_URL` is a public `https` repository.

## How a gift works

1. The form posts to `POST /api/gifts`.
2. The app picks a starter, or uses the one the giver chose: shop, portfolio, business, or blog.
3. Create saves a Blobs record with `status: "building"` and returns `{SITE_URL}/g/{id}` immediately (target under 3 seconds). Personalisation is not awaited on this request.
4. Netlify Server keeps the instance alive with `context.waitUntil` while `buildGift` runs Agent Runner (or the stub), example copy, hero, and domain checks in the background.
5. The create UI (and unwrap, if opened early) polls `GET /api/gifts/{id}` every 2 seconds until `ready` or `fallback`. `GET /preview/{id}` returns the one-page site. Gift links at `/g/{id}` are served by the same server.
6. `POST /api/gifts/{id}/claim` records the claim. The Deploy to Netlify button sends the recipient to their own account with the matching starter.

If personalisation throws, times out (including a hard 5-minute build deadline), or returns nothing usable, the gift is saved as `fallback`. The unwrap page shows a short list of name ideas, a short list of domain ideas, and the starter page with its original copy.

Every gift shows a short list of domain names across `.com`, `.co`, `.io`, `.app`, `.shop`, and `.studio`. The names use a few patterns, such as the two main words, a short form, and a `get` prefix. Availability is checked with RDAP through the IANA bootstrap list and cached in Blobs. A clear registry 404 is available, a domain record is taken, and a missing or failed check stays unknown. Each name has a plain search link to a registrar. There are no affiliate parameters, and the app does not register or buy domains.

## Starters

Each folder under `templates/` is a one-page site that can be deployed on its own:

| Folder | Page |
| --- | --- |
| `templates/shop` | A small shop |
| `templates/portfolio` | A short portfolio |
| `templates/business` | A small business page |
| `templates/blog` | A single essay and two shorter pieces |

`index.html` contains placeholders such as `{{businessName}}`. `defaults.json` is the untouched starter. `build.mjs` writes `dist/index.html`, using environment values when they are present and the defaults when they are not.

The same HTML is embedded into the server at build time by `scripts/embed-templates.mjs`, so the preview does not read the template files from disk in production.

## Environment variables

Set runtime variables in the host's environment UI or with the host CLI, with a scope that includes Functions. Values written only in `netlify.toml` are not available to functions.

Copy `.env.example` to `.env` for local development. `.env` is gitignored. Do not commit tokens.

| Variable | Required | Purpose |
| --- | --- | --- |
| `SITE_URL` | No | Public origin used in gift links, with no trailing slash needed. When unset, links use the request origin, or the site URL from the function context. The example value is `https://pitchmoon.com`. |
| `DEPLOY_REPOSITORY_URL` | No | Public GitHub or GitLab repository URL for the Deploy to Netlify button. The button clones `templates/<starter>` from it. Leave empty until that repository is public. |
| `AGENT_RUNNERS_ENABLED` | No | `true` sends personalisation to an Agent Runner. Any other value, including the default `false`, uses the local stub. The stub makes no outbound request. |
| `NETLIFY_AUTH_TOKEN` | Only with runners | Bearer token for the Agent Runner API. Set it in the host environment. |
| `AGENT_RUNNER_SITE_ID` | Only with runners | Site id the run starts on. |
| `AGENT_RUNNER_AGENT` | No | Agent name. Defaults to `claude`. |
| `AGENT_RUNNER_BRANCH` | No | Branch the run starts from. Empty uses the site's production branch. |
| `PERSONALISATION_TIMEOUT_MS` | No | How long the background build waits for the Agent Runner. Default `240000` (4 minutes). Capped under the 5-minute build deadline so a slow run still becomes a stub fallback. Create itself does not wait on this. |
| `PERSONALISATION_STUB_MODE` | No | `ok` (default), `fail`, or `timeout`. `fail` and `timeout` save a fallback gift so you can see that screen. Ignored when runners are enabled. |
| `PERSONALISATION_STUB_DELAY_MS` | No | Optional pause before the stub returns. Default `0`. |
| `AI_IMAGES_ENABLED` | No | `true` asks the AI gateway for one illustration per gift. Default is off, and the page uses a generated SVG instead. See the cost note below. |
| `UNSPLASH_ACCESS_KEY` | No | When set, one photo search fills the hero (if AI images are off) and up to three item stills. Photos stay hotlinked, with a photographer credit. Demo Unsplash apps are limited to about 50 requests per hour; on 403/429 the build soft-falls back to SVG/empty cards and pauses further searches until the window resets. |
| `GIFT_CARD_ENCRYPTION_KEY` | No | Encrypts an optional gift-card link or code in Blobs. At least 16 characters. When unset, the gift-card step is off and a code is refused. |

Deployed functions store gifts in Netlify Blobs. Production deploys use a store named `gifts`. Other deploy contexts use `gifts-<context>`, for example `gifts-deploy-preview`, so a preview does not write into the production store. Preview deploys share one preview store. No blob token is required in the repo. The host injects access inside functions.

`npm run dev` needs Node 24. It removes `dist`, then starts the local server, which serves gift links, the gift API, and previews. Local dev keeps gifts in `.netlify/blobs-local` so a reload does not drop them. A deployed site uses Netlify Blobs.

The optional image path uses `gemini-3.1-flash-lite-image` through the AI gateway. Netlify's published image-output rate for that model is $30 per 1 million tokens. A 1K image is about 1120 tokens, about $0.034, about 6 credits, plus the short prompt. One US dollar is 180 credits. Leave `AI_IMAGES_ENABLED` false unless you mean to spend that.

## Personalisation

`createPersonaliser()` in `src/server/personalise.ts` is the switch.

- Runners off: `src/server/stub.ts` drafts a business name, a tagline, three lines, and name and domain ideas from the idea text, then fills the chosen starter.
- Runners on: `src/server/agent-runner.ts` calls the public Agent Runner API. Tests pass a fake `fetch`. The default configuration never constructs that client.

The stub is deterministic and does not call a paid API. Tests cover that `fetch` is not called when runners are off.

## Enabling Agent Runners later

Agent Runner calls spend plan credits. Leave `AGENT_RUNNERS_ENABLED` unset or `false` until you mean to spend them. Do not turn the flag on in tests.

When you are ready:

1. Create a personal access token in the host UI and set `NETLIFY_AUTH_TOKEN` there. Do not put the token in git or in `netlify.toml`.
2. Set `AGENT_RUNNER_SITE_ID` to the site that should run the agent.
3. Set `AGENT_RUNNERS_ENABLED` to `true`.
4. Redeploy. Function environment changes apply on the next deploy.
5. Optionally set `AGENT_RUNNER_AGENT`, `AGENT_RUNNER_BRANCH`, and `PERSONALISATION_TIMEOUT_MS`.

With the flag on, creating a gift does this:

1. `POST /api/gifts` writes `building` and returns the gift URL. `waitUntil` starts the background build.
2. The build calls `POST https://api.netlify.com/api/v1/sites/{site_id}/agent_runners` with `mode` set to `ask`, so the run answers with copy and does not edit the repository.
3. Poll `GET /api/v1/agent_runners/{id}` until the state is `done`, `error`, `cancelled`, `archived`, or `await_input`.
4. On `done`, read `result` from `GET /api/v1/agent_runners/{id}/sessions` and parse the JSON copy into the starter, then write `ready`.
5. On runner timeout, `await_input`, or the 5-minute build deadline, `POST /api/v1/agent_runners/{id}/stop` when needed and save the fallback gift.

Create is no longer capped by the Netlify Server 20-second response header: the URL returns first, and personalisation continues off the request path. `PERSONALISATION_TIMEOUT_MS` applies only to that background work.

If the token or site id is missing, the client does not call the API. The gift is saved as a fallback.

## Deploy this app

`netlify.toml` sets the build command to `npm run build`, the publish directory to `dist`, and Node 22. The build embeds the starters, typechecks, and builds the pages.

1. Push this repository and create a site from it. The build settings are already in `netlify.toml`.
2. Add the environment variables above in the site's environment settings, scoped to Functions. Set `SITE_URL` to the public origin you want in gift links.
3. Deploy by pushing to the production branch.
4. Open the site, create a gift, and open the gift link.

`/g/*` rewrites to the unwrap page. Gift data is served by functions at `/api/gifts` and `/preview/:id`.

## The Deploy to Netlify button

The button is the claim. Choosing it records `claimedAt` and opens:

```text
https://app.netlify.com/start/deploy?repository=REPOSITORY&create_from_path=templates/shop
```

`create_from_path` is `templates/shop`, `templates/portfolio`, `templates/business`, or `templates/blog`. The template repository has to be public on GitHub.com or GitLab.com. A private repository will not deploy from the button.

When personalisation succeeded, the link hash carries `BUSINESS_NAME`, `TAGLINE`, `SUMMARY`, `HIGHLIGHT_1`, `HIGHLIGHT_2`, `HIGHLIGHT_3`, `RECIPIENT_NAME`, and `NOTE`. The starter build reads those and writes the page. Long values are dropped from the hash if the URL would grow past 1800 characters. The in-app preview still has the full text.

On a fallback gift the hash is omitted, so the recipient deploys the untouched starter.

If this repository stays private, copy the `templates` directory to a public repository and set `DEPLOY_REPOSITORY_URL` to that public URL. Until the variable is a public `https` URL, the unwrap page explains that deploying into the recipient's account is not available from this host yet.

After the page is in their account, they buy a domain there if they want one.

## Why this matters for Netlify

Pitch Moon is a gift loop that ends on Netlify: a giver creates a personalised starter, the recipient unwraps a live preview with a shortlist of free-looking domains, then deploys into their own Netlify account with one button. Each gift can seed a new Netlify user, a new site, and later a domain purchase without Pitch Moon taking payment.

That is a viral growth path for Netlify: festive share → personalised site → Deploy to Netlify → domain. A tighter campaign later could deep-link shortlisted hosts into Netlify Domains after deploy; this app does not do that yet. The unwrap page stays recipient-first and does not pitch Netlify growth.

## Tests

```bash
npm test
```

The tests use an in-memory gift store and the stub. The Agent Runner test uses a fake `fetch` and does not contact the API. `npm run build` typechecks and builds the pages.

To see the fallback screen locally, set `PERSONALISATION_STUB_MODE` to `timeout` or `fail`, restart, and create a gift.

## Layout

```text
index.html                  Create page
unwrap.html                 Unwrap page
netlify/server/index.ts     Gift API, preview, unwrap, waitUntil build
src/server                  Gift logic, stub, and Agent Runner client
templates                   Four deployable starters
```

The footer on the app pages reads: Built by Richard Botley.
