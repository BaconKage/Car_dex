"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { BRAND } from "@/lib/brand";
import { getCar, type Car } from "@/lib/dex";
import { go } from "@/lib/route";
import { saveProfile } from "@/lib/store";
import { CarArt } from "./CarArt";
import { FitText } from "./FitText";
import { PaintedCard } from "./PaintedCard";

const PARADE: [string, string][] = [
  ["vw-beetle", "#7fb2c9"], ["porsche-911", "#1f6b45"], ["suzuki-swift", "#c81f22"], ["ford-f150", "#1f55b5"],
  ["bajaj-re", "#f3c318"], ["mazda-mx5", "#b11226"], ["vw-type-2", "#ee6a1c"], ["ferrari-f40", "#c81f22"],
  ["toyota-corolla", "#b9bfc3"], ["mini-classic", "#1f6b45"], ["mercedes-g-class", "#1b1d20"], ["lamborghini-countach", "#f1f2ef"],
];

/** Traffic in primer drives through a spray line and comes out painted. */
export function Parade() {
  const row = (painted: boolean) => (
    <div className={painted ? "lane painted" : "lane"}>
      <div>
        {[0, 1].map((k) => PARADE.map(([id, hex]) => {
          const car = getCar(id)!;
          return <span key={`${k}${id}`} style={{ width: `calc(var(--mm) * ${car.dim[0] * 1.04})` }}><CarArt car={car} paint={painted ? hex : null} /></span>;
        }))}
      </div>
    </div>
  );
  return <div className="parade" aria-hidden="true">{row(false)}{row(true)}<i /></div>;
}

export function QrPanel() {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    void QRCode.toString(location.origin, { type: "svg", margin: 0, color: { dark: "#15181a", light: "#0000" } }).then(setSvg);
  }, []);
  return (
    <div className="qr">
      <div dangerouslySetInnerHTML={{ __html: svg }} role="img" aria-label="QR code for this page" />
      <p><b>You need your phone for this.</b> Scan the code to open {BRAND.name} on it. Cars are only collected with a live phone camera: there's nowhere to upload a picture.</p>
    </div>
  );
}

const SHOWCASE: { car: string; hex: string }[] = [
  { car: "vw-golf", hex: "#1f55b5" },
  { car: "bmw-x5", hex: "#8a1420" },
  { car: "toyota-gr-yaris", hex: "#e9ece8" },
  { car: "nissan-skyline-r34", hex: "#1c4fd0" },
  { car: "bugatti-veyron", hex: "#b9bfc3" },
];
const FINISHES = ["Solid", "Metallic", "Pearl", "Candy", "Chrome"];

export function Landing() {
  const [i, setI] = useState(3);
  const pick = SHOWCASE[i], car = getCar(pick.car) as Car;
  return (
    <main className="landing">
      <div className="landing-copy">
        <p className="wordmark">{BRAND.name}</p>
        <FitText as="h1" max={128}>Every car</FitText>
        <FitText as="p" max={128} className="h1-more">starts in primer</FitText>
        <p className="landing-line">Find one in the street, point your phone at it, and spray its card in the colour you saw. There are 151 to find.</p>
        <QrPanel />
        <button className="link" onClick={() => { void saveProfile({ welcomed: true }); go("dex"); }}>Look through the dex on this screen</button>
      </div>
      <div className="landing-card">
        <PaintedCard key={pick.car} car={car} hex={pick.hex} live />
        <div className="segments" role="group" aria-label="Paint finish">
          {FINISHES.map((f, k) => <button key={f} aria-pressed={i === k} onClick={() => setI(k)}>{f}</button>)}
        </div>
        <p className="landing-note">The rarer the car, the better the paint.</p>
      </div>
      <Parade />
    </main>
  );
}

export function Welcome() {
  const start = (to: "scan" | "dex") => { void saveProfile({ welcomed: true }); go(to); };
  return (
    <main className="welcome">
      <p className="wordmark">{BRAND.name}</p>
      <div className="welcome-title">
        <h1 data-heading tabIndex={-1} aria-label="Every car starts in primer">
          <FitText as="span" max={96}>Every car</FitText>
          <FitText as="span" max={96}>starts in primer</FitText>
        </h1>
      </div>
      <Parade />
      <p>Find one in the street and point your phone at it. You'll learn what it is, then spray its card in the colour you saw. There are 151 to find.</p>
      <div className="welcome-actions">
        <button className="btn btn-red btn-wide" onClick={() => start("scan")}>Open the camera</button>
        <button className="btn btn-ghost btn-wide" onClick={() => start("dex")}>Look around first</button>
      </div>
      <p className="quiet">On foot or in the passenger seat only. Never while driving.</p>
    </main>
  );
}
