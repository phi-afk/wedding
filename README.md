# Lucy & Phi — wedding website

Live at **https://lucyandphiswedding.com** (password protected).

| Folder | What it is |
|---|---|
| `public/` | The website itself: `index.html` (all the words), `styles.css`, `main.js`, `photos/` |
| `functions/_middleware.js` | Password gate in front of every page and photo |
| `public/email/` | Images for the emailed invitation. **Public, no password** (email apps can't sign in), so put nothing else here |
| `functions/api/rsvp.js` | Checks each RSVP and passes it to the Google Sheet |
| `apps-script/Code.gs` | Template of the script inside the "Wedding RSVPs" Google Sheet (the live copy holds the secret) |

Hosting: a Cloudflare **Worker** named `wedding` with static assets, connected to this
GitHub repo. `wrangler.jsonc` points it at `worker/index.js`, which runs the password
gate and RSVP handler from `functions/` in front of the files in `public/`. The name in
`wrangler.jsonc` must match the Worker's name in Cloudflare or the build fails. Every
commit to `main` republishes in about a minute.

Cloudflare secrets (Worker → Settings → Variables and Secrets): `SITE_PASSWORD`, `AUTH_SECRET`,
`RSVP_SCRIPT_URL`, `RSVP_SCRIPT_SECRET`. Never put their values in this repo.

## Common changes

- **Edit wording:** change `public/index.html` on GitHub (pencil icon) and commit.
- **Change the password:** update `SITE_PASSWORD` in Cloudflare, then Deployments →
  Retry latest. Everyone is signed out and needs the new password.
- **See RSVPs:** the "Wedding RSVPs" Google Sheet. Each response is a row; when a guest
  edits theirs, the older row is greyed out and struck through.
- **Preview locally:** open `public/index.html` in a browser. The password and RSVP
  saving only work once deployed. Sending the form locally shows the thank-you panel
  without saving anything.

## Still to fill in before invites go out

- [ ] Event times for each day (Schedule section and the "When" card say "to follow")
- [ ] Hotel photo: get permission from the resort / Flight Centre, or replace
      `public/photos/hotel-*` with an approved image
