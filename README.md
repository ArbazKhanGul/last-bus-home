# Last Bus Home

A 3D traffic-jam puzzle for Android. Send vehicles out of a packed lot, match them to the line of waiting passengers, get everyone home. 210 levels across 21 places: Old Town, City School, Neon, Snow Village, City Hospital, Steel Works, Blossom, Palm Beach, University, Fun Fair, Airport, Ice Castle, Desert Fort, Harbour, Dino Museum, Cricket Stadium, Sunny Farm, Fire Station, Space Centre, Volcano Island and Central Station. At the Airport and Central Station, passengers walk off the plane or train at the start of a level, and travellers in white board it themselves once enough vehicles have left to open the gate. The plane takes off, or the train pulls out, when you win. Every level after the third has an optional crown challenge. Helicopters, a daily puzzle, endless free ride, replays, a garage, badges with coin rewards, a daily streak, five music styles, background sounds that follow the place or that you pick yourself, and daily gifts.

## Play or install
- `dist-apk/LastBusHome-1.5.0.apk`: copy to a phone (Android 8.0 or newer) and open it. Allow "install unknown apps" when asked.
- `dist-apk/LastBusHome-1.5.0.aab`: the file Google Play asks for.

`android/release.jks` and `android/keystore.properties` are the signing key. **Back them up.** Without them you cannot update the app once it is published.

## Develop
    npm install
    npm run dev          # play in a browser
    npm run levels       # regenerate all levels (add `-- 120` to keep the first 120)
    node tools/add-travellers.mjs   # after `levels`: put travellers and gates into levels 101-110 and 201-210
    node tools/build-goals.mjs   # pick the crown challenges after changing levels
    npm test             # prove every level is winnable without boosters
    npm run build && cd android && ./gradlew assembleRelease bundleRelease

## What player reviews said, and what this game does
| Complaint in similar games | Here |
|---|---|
| Levels impossible without paying for boosters | Every level is verified winnable with no help |
| "Hard" labels that are wrong | Label comes from a simulated win rate |
| Long or constant ads, pay-to-win | No ads, no purchases, no network permission |
| Dead ends that waste the attempt | Free undo, and a free rewind to the last winnable position |
| Immovable cones that deadlock a level | Every obstacle can be cleared |

Sources: App Store reviews for [Bus Jam](https://apps.apple.com/us/app/bus-jam/id6450176534) and [Bus Frenzy](https://apps.apple.com/us/app/-/id6654917975), and the [AppMagic bus puzzle analysis](https://appmagic.rocks/blog/bus-puzzle-trend-2026).

## Credits
Textures and HDRIs: [Poly Haven](https://polyhaven.com), CC0. Fonts: Overpass and Doto, SIL OFL. Rendering: three.js, MIT. Vehicles, people, places, levels, logo, sounds and music are made by the code in this folder. Licence texts are in `public/licenses/` and ship inside the app. `node tools/brand.mjs` redraws the icon and logo.
