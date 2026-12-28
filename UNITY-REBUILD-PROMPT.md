# Rebuild Last Bus Home in Unity

Give this file to a new Claude Code session on a PC that has Unity installed. Open this folder (`LastBusHome`) in that session and say: "Read UNITY-REBUILD-PROMPT.md and do it."

## Goal

Make the same game again as a Unity project, so it runs fast and sharp on weak Android phones. A player must see it as the same game: same levels, same rules, same vehicles and people, same menus, same name and icon.

The current game stays in this folder as the reference. Do not change or delete it. Put the Unity project in a new folder next to `src`, named `unity`.

## What must be installed on the PC

- Unity Hub, and a Unity 6 LTS editor with the "Android Build Support" module (it includes the Android SDK, NDK and OpenJDK).
- Node.js 20 or newer, to run the current game and its level tools.
- Free disk: 30 GB or more. Memory: 16 GB or more.

Check these first. If Unity is missing, stop and tell the user what to install.

## What the current game is

A puzzle game. Vehicles are parked in a jam. The player taps a vehicle, it drives out to a bay, and waiting people of the same colour get on. The level is won when everyone is picked up.

- Built with Three.js and plain JavaScript, wrapped in an Android WebView app.
- Run it to see it: `npm install`, then `npm run dev`, and open the shown address in a browser at a phone-shaped window.
- Version now: 1.5.2, versionCode 8, package `com.lastbushome.game`, minSdk 26.

## Where things are

| Part | Files | Use in Unity |
|---|---|---|
| Rules of the puzzle | `src/core/rules.js` | Rewrite in C#. Behaviour must match exactly. |
| Levels (200) and goals | `src/core/levels.json`, `src/core/goals.json`, `src/core/gen.js` | Load the same JSON files. Do not redesign levels. |
| Level builder and checker | `tools/build-levels.mjs`, `tools/verify-levels.mjs` (`npm test`) | Keep using them; they prove every level can be won. |
| Game flow, coins, boosters, helicopter, plane and train levels | `src/game.js` | Rewrite in C#. |
| Menus, map, garage, badges, gifts, settings, saved progress | `src/ui.js`, `src/style.css` | Rebuild in Unity UI (UI Toolkit or uGUI). Keep layout, colours and texts. |
| Vehicles, people, buildings, places | `src/render/vehicles.js`, `people.js`, `models.js`, `city.js`, `places.js`, `themes.js` | These shapes are made by code. Export them to glTF or FBX (see below) and import into Unity. |
| Lighting, glow, weather, light beams, reflections | `src/render/stage.js`, `pipeline.js`, `fx.js`, `volumetric.js`, `ground.js` | Do again with URP. Do not port the shaders line by line. |
| Sounds and music | `src/audio.js` | Sound is made by code. Record each sound and each music track to audio files, or write them again. |
| Logo and icon | `brand/logo.svg`, `brand/icon.svg`, `src/logo.js` | Use as they are. |
| Textures and skies | `public/tex`, `public/env` | Use as they are (CC0 from Poly Haven; licences in `public/licenses`). |
| Fonts | Overpass, Doto (open licence) | Use the same fonts. |

## How to move the 3D models

The vehicles, people and buildings are built by JavaScript code, not stored as model files. Write a small script in the current project that builds each model and saves it with Three.js `GLTFExporter`, one file per model, with its colours. Import those files into Unity. Check each one against the current game by eye.

## How to make it fast and sharp

This is the reason for the rebuild, so treat it as a requirement.

- Use the Universal Render Pipeline (URP) with the mobile settings.
- Render at the phone's full sharpness. Never lower the resolution to gain speed; cut effects instead.
- Bake the lighting and shadows for the level scenery. Only moving things (vehicles, people) get live shadows, and on the lowest quality level use simple blob shadows.
- Use GPU instancing or the SRP Batcher for people and repeated objects.
- Offer quality levels (Fastest, Low, Medium, High, Auto). Auto measures the phone once on the menu and picks a level.
- Target 60 pictures per second on a mid phone and a steady 30 on a 2 GB phone.
- Show the logo and a moving loading bar at once when the app opens. No blank or frozen screen.

## Android and Play Store

- Package name must stay `com.lastbushome.game`.
- versionCode must be higher than 8. Use version 2.0.0.
- Sign with the existing key: `android/release.jks` and `android/keystore.properties`. Never make a new key and never overwrite these files. Without the same key Play Store will not accept the update. Do not put these files in git or send them anywhere.
- Build both an APK (for testing) and an AAB (for Play Store). Copy them into `dist-apk` with the version in the name.
- Saved progress: the current game saves a JSON text in Android SharedPreferences named `save`, key `s`. Read it on first start so players keep their level, coins and stars.

## Order of work

1. Check the tools. Run the current game and play several levels to learn it.
2. Create the Unity project with URP and the Android target.
3. Port the rules and load the levels. Write a test that plays every level's known solution and confirms a win, the same as `npm test` does.
4. Export and import the models.
5. Build one level scene that looks right, with lighting baked. Compare with the current game side by side.
6. Add game flow, then menus, then sound, then special levels (helicopter, plane, train).
7. Add quality levels and the loading screen.
8. Build the APK, test on an emulator and on a real low phone, and measure the speed.
9. Report what was tested and what was not.

## Rules for the work

- Only use assets made in this project, CC0 assets, or open-licence fonts. Nothing copied from other games.
- Do not change level design or game rules. If something cannot be done the same way in Unity, say so and ask.
- Use simple English when reporting to the user.
