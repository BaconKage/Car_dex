"use client";

import { useMemo, useRef, useState } from "react";
import { inkOn } from "@/lib/art/paint";
import { badges, dayOf, levelOf, streakOf, summary } from "@/lib/game";
import { download } from "@/lib/share";
import { exportBackup, findCar, importBackup, saveProfile, useGarage } from "@/lib/store";
import { FitText } from "./FitText";
import { PaintStrip } from "./PaintStrip";
import { listenToTilt, tiltNeedsAsking, usePhoto } from "./PaintedCard";

export function Licence() {
  const { catches, profile } = useGarage();
  const s = useMemo(() => summary(catches, findCar), [catches]);
  const list = useMemo(() => badges(catches, findCar), [catches]);
  const lv = levelOf(s.xp);
  const [status, setStatus] = useState("");
  const [tilt, setTilt] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  // Your best find is your portrait.
  const best = useMemo(() => [...catches].sort((a, b) => (findCar(b.carId)?.rarity ?? 0) - (findCar(a.carId)?.rarity ?? 0) || b.at - a.at)[0], [catches]);
  const portrait = usePhoto(best?.photo);
  const first = catches[0];

  return (
    <main className="page">
      <h1 className="sr" data-heading tabIndex={-1}>Your spotter's licence</h1>
      <article className="licence" style={best ? { background: best.paint.hex, color: inkOn(best.paint.hex) } : undefined}>
        <p className="licence-kind">Spotter's licence</p>
        <div className="licence-main">
          <div className="portrait">{portrait ? <img src={portrait} alt="Your best find" /> : <span>Your best find goes here</span>}</div>
          <div>
            <label className="licence-name">
              <span className="sr">Your name</span>
              <input value={profile.name} placeholder="Your name" maxLength={20} autoComplete="nickname" onChange={(e) => void saveProfile({ name: e.target.value })} />
            </label>
            <p>Class {lv.level}, issued {first ? new Date(first.at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "on your first find"}</p>
          </div>
        </div>
        <FitText max={64} as="h2">{lv.title}</FitText>
        <div className="xp"><i style={{ width: `${lv.progress * 100}%` }} /></div>
        <p>{s.xp.toLocaleString("en")} XP{lv.next && `. ${lv.next.title} at ${lv.next.at.toLocaleString("en")}.`}</p>
      </article>

      <dl className="tallies">
        <div><dt>Of the 151</dt><dd>{s.core}</dd></div>
        <div><dt>Off-list</dt><dd>{s.offList}</dd></div>
        <div><dt>Makes</dt><dd>{s.makes}</dd></div>
        <div><dt>Countries</dt><dd>{s.origins}</dd></div>
        <div><dt>Streak</dt><dd>{streakOf(catches, dayOf())}</dd></div>
        <div><dt>Called right</dt><dd>{s.eye === null ? "–" : `${Math.round(s.eye * 100)}%`}</dd></div>
      </dl>
      <PaintStrip latest={s.latest} />

      <section>
        <h2>Endorsements, {list.filter((b) => b.have >= b.need).length}/{list.length}</h2>
        <ul className="badges">
          {list.map((b) => (
            <li key={b.id} data-on={b.have >= b.need}>
              <b>{b.name}</b><span>{b.how}</span>
              {b.have < b.need && b.need > 1 && <small>{b.have} of {b.need}</small>}
            </li>
          ))}
        </ul>
      </section>

      <section className="settings">
        <h2>Settings</h2>
        <label><span>Sound<small>Engines, spray and shutter</small></span><input type="checkbox" checked={profile.sound} onChange={(e) => void saveProfile({ sound: e.target.checked })} /></label>
        <label><span>Miles and pounds<small>Instead of km/h and kg</small></span><input type="checkbox" checked={profile.units === "imperial"} onChange={(e) => void saveProfile({ units: e.target.checked ? "imperial" : "metric" })} /></label>
        {tiltNeedsAsking() && (
          <label><span>Tilt to shine<small>Let the light follow your phone</small></span><input type="checkbox" checked={tilt} onChange={async () => setTilt(await listenToTilt(true))} /></label>
        )}
        <h3>Your collection lives on this phone</h3>
        <p>Photos never leave it, apart from the moment one is identified. Clearing your browser deletes everything, so keep a backup.</p>
        <div className="actions">
          <button className="btn" disabled={!catches.length} onClick={async () => { download(await exportBackup(), `cardex-${dayOf()}.json`); setStatus("Backup saved to your downloads"); }}>Save a backup</button>
          <button className="btn" onClick={() => file.current?.click()}>Restore a backup</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try { const n = await importBackup(f); setStatus(n === 1 ? "1 sighting restored" : `${n} sightings restored`); }
            catch { setStatus("That file isn't a Cardex backup"); }
          }} />
        </div>
        <p role="status" className="quiet">{status}</p>
      </section>
    </main>
  );
}
