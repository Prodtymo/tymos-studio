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

## What is not built yet

- Waveform view and comments pinned to a time in the song
- Telegram ping when the artist comments
- Flip between two versions at the same spot in the song (A/B compare)
- "Approve this version" button
