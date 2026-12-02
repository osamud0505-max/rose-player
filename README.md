# Rose Player

A personal Spotify player with an early-2000s skinned-media-player look: LCD clock, scrolling
title, an animated spectrum, chunky glossy buttons, a spinning disc, and swappable skins.

Plain HTML, CSS and JavaScript. No build step and no server: it logs in to Spotify with PKCE,
so no secret is stored anywhere.

## How playback works

- **Remote mode (the reliable one on Android).** Play music in the Spotify app as usual. Rose
  Player shows what is playing and controls it: play, pause, skip, seek, shuffle, repeat, volume,
  and starting playlists. Pick the device in the DEVICES tab.
- **In-app mode.** On a computer, Rose Player also shows up as its own Spotify device ("This
  device") and plays audio itself. Spotify's in-browser player is unreliable on Android, so if it
  doesn't show up on your phone, use remote mode.
- The spectrum is animation, not real audio analysis: Spotify doesn't let apps read its audio.

## One-time setup

1. **Turn on hosting.** On GitHub, open this repo's **Settings**:
   - **General → Danger Zone → Change visibility → Public.** (Free GitHub accounts can only host
     Pages from public repos. Nothing secret is in this code.)
   - **Pages → Build and deployment → Source: Deploy from a branch → Branch: `main`, folder `/ (root)` → Save.**
   - After a minute the site is at `https://osamud0505-max.github.io/rose-player/`.
2. **Create a Spotify developer app** at <https://developer.spotify.com/dashboard> (log in with
   your Spotify account):
   - **Create app.** Any name and description.
   - **Redirect URI:** `https://osamud0505-max.github.io/rose-player/` (exactly, with the
     trailing slash), then click **Add**.
   - **Which API/SDKs:** tick **Web API** and **Web Playback SDK**. Accept the terms, **Save**.
   - Open the app's **Settings** and copy the **Client ID**.
3. **Connect.** Open the site, tap **☰**, paste the Client ID, tap **Connect Spotify**, approve.
4. **Install on Android.** In Chrome, open the site, tap **⋮ → Add to Home screen → Install**.
   It then opens full screen like an app.

Limits from Spotify: your developer app is in Development Mode, which needs the owner to have
Premium and allows up to 5 users you add by email under **User Management**.

## Preview without Spotify

Add `?demo` to the address to see the skin animate with a made-up track.

## Code map

- `js/auth.js` – PKCE login and token refresh
- `js/api.js` – Spotify Web API calls (only endpoints Development Mode apps still have)
- `js/app.js` – state and UI wiring
- `js/visualizer.js` – the fake spectrum
- `js/themes.js` – skins (color tokens only)
- `css/style.css` – the whole look

## Later: home-screen widget

A web app can't put a widget on the Android home screen. The plan is a small Android app whose
widget uses Spotify's Android App Remote SDK for now-playing and controls, reusing this design.
