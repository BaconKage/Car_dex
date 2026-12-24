# Cardex

A pokédex for real cars. Point your phone at a car in the street, find out what it is, and spray its card in the colour you saw. There are 151 to find.

The camera is the only way in: there is no upload, no gallery picker and no paste. On a computer you get a QR code and can browse, but not scan.

What's built, what's next and why it works the way it does: [docs/PRODUCT.md](docs/PRODUCT.md).

## Run it

You need Node 22.

```sh
npm install
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
npm run dev
```

Without credentials the app still runs. Every scan then returns a random car, labelled "Demo scan", so you can try the rest of the game.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 3000 |
| `npm run build`, `npm start` | Production build and server |
| `npm test` | Checks the car data, the game rules and the identify route |
| `npm run typecheck` | TypeScript |

### On your phone

Phone browsers only allow the camera on `https://` pages, so `http://192.168.x.x:3000` won't work. Either deploy it, or put a tunnel with https in front of your dev server.

## Put it online

It's a standard Next.js app. On Vercel: import the repository, add `ANTHROPIC_API_KEY` as an environment variable, deploy. All the settings are in [.env.example](.env.example).

Before you share the link widely:

- **Set a spending limit** in the Claude Console. Every scan is a paid API call and there are no accounts.
- **Add a shared rate limiter.** The one in `app/api/identify/route.ts` counts per server instance, which slows one person down but doesn't cap the total. Vercel's firewall rules or a Redis counter will do it.
- **Check the name.** Other car-spotting apps are already called CarDex. The name lives in `lib/brand.ts` and `package.json`.

## How a scan works

1. `components/Scanner.tsx` opens the rear camera with `getUserMedia`. A small detector (MediaPipe, on the phone, nothing sent) finds the car and frames it.
2. The shutter takes one frame from the live video and crops it to the car, at most 1280 × 960.
3. `app/api/identify/route.ts` sends that frame to Claude with the list of 151 and gets back structured data: the car, how sure it is, what gave it away, the paint colour, and where the number plates and faces are.
4. Photos of screens, posters and toys are turned away. If two models look alike from that angle, the player chooses, with a tip on what to check.
5. Number plates and faces are blurred on the phone before the photo is saved.
6. The card arrives in primer and the player paints it.

## Where things are

| Path | |
| --- | --- |
| `lib/dex/cars.ts` | The 151 cars: figures, facts, how to spot them |
| `lib/art/` | Side-view drawings to scale, paint colours, and the WebGL paint shader |
| `lib/game.ts` | XP, levels, daily hunts, streaks, endorsements |
| `lib/sound.ts` | Engine, spray and shutter sounds, all generated |
| `lib/store.ts` | The collection, in the browser's IndexedDB |
| `components/` | One file per screen |
| `app/globals.css` | All the styling, colours at the top |

## Privacy

There are no accounts, analytics or location permission. The collection stays on the phone. A photo leaves it once, to be identified; this app's server passes it to the Claude API and doesn't store it. Anthropic keeps API data under its own retention policy, so mention that in your privacy notice.

## Credits

Car detector: EfficientDet-Lite0 from [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/object_detector) (Apache 2.0). Type: [Anybody](https://github.com/Etcetera-Type-Co/Anybody) and [Overpass](https://github.com/RedHatOfficial/Overpass) (OFL). Car names and trademarks belong to their owners; the drawings are generic outlines, not licensed artwork.
