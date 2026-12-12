# Mix review: one-time Cloudflare setup

The code is in the repo. Cloudflare needs four things switched on once. Do them in this order,
then push the code (or redeploy) and open `https://tymostudio.com/admin`.

Button names in the dashboard move around from time to time, so go by the idea if a label differs.

## 1. Create the database (D1)

1. Cloudflare dashboard, then **Storage & databases**, then **D1 SQL database**, then **Create database**.
2. Name it `tymos-studio-db`. Create it.
3. Open it and go to the **Console** tab.
4. Open `migrations/0001_init.sql` from this repo, copy everything, paste it into the console, press **Execute**.
   It is safe to run twice.

## 2. Create the file storage (R2)

1. **Storage & databases**, then **R2 object storage**, then **Create bucket**.
2. Name it `tymos-studio-audio`. Leave everything else on default.
3. Do NOT turn on public access or attach a custom domain. The bucket must stay private.
   Only the website's own code reads it, which is what keeps the mixes unlisted.
4. Cloudflare may ask for a card to enable R2. The free allowance (10 GB) is far more than a
   mix-review tool needs, so it should cost nothing.

## 3. Connect both to the website

1. **Workers & Pages**, open the `tymos-studio` project, then **Settings**, then **Bindings**.
2. **Add**, then **D1 database**. Variable name must be exactly `DB`. Pick `tymos-studio-db`.
3. **Add**, then **R2 bucket**. Variable name must be exactly `AUDIO`. Pick `tymos-studio-audio`.
4. Add them for **Production**. Add them for **Preview** too if you want to test on preview deploys.

## 4. Set your admin password

1. Same project, **Settings**, then **Variables and Secrets**, then **Add**.
2. Type **Secret**. Name `ADMIN_PASSWORD`. Value: a long password, at least 12 characters.
   A few random words works well. Do not reuse a password from anywhere else.
3. The Telegram secrets you already have stay as they are.
4. If you ever change this password, everyone (including you) gets logged out. That is intended.

## 5. Deploy and try it

1. Push the code so Cloudflare rebuilds, or hit **Retry deployment** after adding the bindings.
   Bindings and secrets only apply to a NEW deployment.
2. Go to `https://tymostudio.com/admin`, log in, create a project, upload an MP3.
3. Open the client link in a private/incognito window to see what the artist sees.

## How it behaves

- Client links look like `/review/<22 random characters>`. Nobody can guess them. Anyone you send
  one to can listen, so treat them like unreleased music: send them only to the artist.
- Upload an MP3 (320 kbps) from your DAW. WAV, M4A and FLAC also work. Maximum 90 MB per file.
- Version numbers only go up. Deleting v1 does not make v2 become v1.
- Deleting a project deletes its files and kills its link.
- Five wrong passwords from one place locks login for 15 minutes.
- Neither page is listed by Google (`noindex` on both the pages and the headers).
- The waveform is worked out in YOUR browser when you upload, so the artist's phone only draws it.
  Versions uploaded before that existed still get a waveform: the artist's browser works it out.
- Each version has a Download button. The artist gets a popup first: it is a review copy, and the
  final WAV comes after everything is finished and paid. Files are named "Artist - Song (v2).mp3".
- Admin shows one label per version: **Not played yet**, **Played** or **Downloaded** (with the time).
  "Played" means about 10 seconds of real listening, not just opening the page. No pings for this.
  You listening or downloading while logged in never counts.
- The client page says (one small line) that you can see whether they played or downloaded.
  Worth one matching sentence in the privacy policy.

- **Notes (slice 2).** On the latest version the artist adds notes either "At 1:23" (the chip follows the
  playhead and locks the moment they start typing) or "Overall". Notes are drafts, visible only to them,
  until they press **Send feedback**. Sending turns all drafts into one numbered revision, locks them,
  and pings you once on Telegram with a link to `/admin?project=<id>`.
- **Revisions.** 2 are included for mixing. The count survives deleting versions. After 2, the artist gets
  a popup (extra revisions are not included in the price) and can still "Send anyway"; the ping says EXTRA.
  The wording of the popups lives in `src/components/NotesBoard.tsx` if you want to change it.
- **Ticks.** In admin, each version lists the artist's sent notes. Tick them off as you fix them. The
  artist never sees the ticks. Clicking a note's time plays that version from there.
- Notes on older versions stay readable (and unsent drafts are labelled "not sent").

- **Mix and Master (slice 3).** When you upload, pick **Mix** or **Master** (it defaults to Master once the
  mix is approved). Numbering is separate: Mix v1, v2... and Master v1, v2... Revisions are counted
  separately too: 2 for mixing, 2 for mastering. Notes always go on the newest version.
- **Status.** Mixing, Mastering or Finished. You can set it by hand in admin. Approvals move it forward:
  approving the mix sets Mastering, approving the final master sets Finished. The artist sees it as a chip.
- **Approvals.** The artist presses **Approve this mix** (or **Approve the final master**), types their name,
  and confirms. There is no undo (they text you if they change their mind). You get a Telegram ping, and admin
  shows who approved and when. An approved stage is closed: no more notes or feedback on it. If you
  upload a Master afterwards, notes open again for that stage.
- **Friends link.** The artist's **Share** button shows a warning, then creates a listen-only link
  (`/listen/...`). Friends can only play the newest version: no notes, approvals, downloads or older versions,
  and it never counts as "played" for you. The artist can turn the link off (and make a new one); you can turn
  it off too from admin ("Turn it off" under the review link).
- **Admin list (slice 4).** Projects show as tiles, three per row: name, status and an **Open** button.
  The filter pills (All / Mixing / Mastering / Finished) narrow the list. Open shows the whole project
  (`/admin?project=<id>`, which is also what the Telegram links use); **All projects** or the browser Back button returns.
- **Notes to do.** A project with notes you haven't ticked gets a red glowing "N to do" badge. **Feedback first** (on by default,
  remembered) puts those projects at the top of the list.
- **Editing anything.** In a project press **Edit details** to change the artist, song name or status. Each version has
  a pencil to change its note or switch it between Mix and Master (numbering is redone automatically).
  This is how you fix a wrong artist name: pick the right artist and the project moves over.
- **Artists.** The **Artists** button lists everyone. New projects pick from this list, or "+ New artist…".
  A name typed in twice (any capitals or spaces) still counts as the same artist. Here you can rename an artist
  (updates all their projects), copy their artist page link, reset that link, or delete an artist with no projects.
- **New on the artist page.** A song whose newest mix or master hasn't been played yet gets a glowing purple "New mix" /
  "New master" badge and moves to the top. Once the artist plays it (about 7 seconds), the badge goes. The page only gets a
  yes/no for this, never any play times.
- **Artist page.** Each artist has a secret link `/artist/...` that lists all their projects with a status chip
  (Mixing / Mastering / Finished) and an Open button to each review page. It shows nothing else. Reset the link if it leaks.
- **Link preview.** When a review link is pasted into iMessage, WhatsApp etc., the preview card shows the song name as the
  title and a purple picture of that song's waveform (from the newest version). The friends' listen link does the same. Chat apps keep old previews for a while,
  so a link they've already seen may show the old card for a bit.
- **Note colours.** Each timed note has its own colour on the waveform dot and its time chip. Hover a dot to read the note.

## Database updates

When a new feature needs new database columns, the file is in `migrations/`. Open it, copy all of it,
paste into the D1 console and press **Execute**. Do this BEFORE the matching code goes live.
Each file is run once, in order.

| File | What it is for | Status |
| --- | --- | --- |
| `0001_init.sql` | First setup | done |
| `0002_peaks_and_tracking.sql` | Waveform + played / downloaded labels | done (slice 1 is live) |
| `0003_notes_and_feedback.sql` | Notes, feedback rounds, revision counting, ticks | done (slice 2 is live) |
| `0004_stages_approvals_share.sql` | Mix/master stages, status, approvals, friends link | done (slice 3 is live) |
| `0005_artists.sql` | Artists table + each project linked to an artist | run before deploying slice 4. Run it ONCE: a second run errors with "duplicate column" |

## What is not built yet

- Nothing planned right now.
