"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PAINTS } from "@/lib/art/paint";
import { FINISH, ORIGIN, dexNo, engineLabel, setOf, type Car } from "@/lib/dex";
import { rank } from "@/lib/duel";
import { buzz } from "@/lib/feel";
import { stat } from "@/lib/game";
import { back, go } from "@/lib/route";
import { shareCard } from "@/lib/share";
import { startEngine, type Engine } from "@/lib/sound";
import { findCar, removeCatch, useGarage, type Catch } from "@/lib/store";
import { CarArt } from "./CarArt";
import { FitText } from "./FitText";
import { BackIcon, ShareIcon } from "./Icons";
import { PaintedCard } from "./PaintedCard";

export function CarSheet({ id }: { id: string }) {
  const { catches, ready } = useGarage();
  const car = findCar(id);
  const mine = useMemo(() => catches.filter((c) => c.carId === id).reverse(), [catches, id]);
  if (!car) return ready ? <main className="page"><p className="empty">There's no such car. <button className="link" onClick={back}>Go back</button></p></main> : null;
  return mine.length ? <Found car={car} mine={mine} /> : <Missing car={car} />;
}

function Bar({ children }: { children?: React.ReactNode }) {
  return <div className="sheet-bar"><button className="round" onClick={back} aria-label="Back"><BackIcon /></button>{children}</div>;
}

function Title({ car }: { car: Car }) {
  return (
    <header className="sheet-title">
      <p>{car.make}</p>
      <FitText as="h1" max={132} heading>{car.model}</FitText>
    </header>
  );
}

function Missing({ car }: { car: Car }) {
  const f = FINISH[car.rarity];
  return (
    <main className="sheet">
      <Bar><span>{dexNo(car)}</span></Bar>
      <Title car={car} />
      <div className="sheet-art" data-morph=""><CarArt car={car} title={`Outline of a ${car.make} ${car.model}`} /></div>
      <section className="lead"><h2>How to spot one</h2><p>{car.tell}</p></section>
      <dl className="facts-list">
        <div><dt>Finish</dt><dd>{f.name}. {f.blurb}.</dd></div>
        <div><dt>Set</dt><dd>{setOf(car)?.name}</dd></div>
        <div><dt>Built</dt><dd>{car.years}{car.origin && `, ${ORIGIN[car.origin]}`}</dd></div>
        <div><dt>Worth</dt><dd>{f.xp} XP</dd></div>
      </dl>
      <p className="locked">Find one to unlock its story, its numbers and its engine.</p>
      <button className="btn btn-red btn-wide" onClick={() => go("scan")}>Open the camera</button>
    </main>
  );
}

function Found({ car, mine }: { car: Car; mine: Catch[] }) {
  const { units } = useGarage().profile;
  const [status, setStatus] = useState("");
  const [removing, setRemoving] = useState<Catch | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const seen = new Map(mine.map((c) => [c.paint.id, c.paint.hex]));
  const latest = mine[0];

  const share = async () => {
    setStatus("Making the picture…");
    try { setStatus((await shareCard(car, latest)) === "saved" ? "Saved to your downloads" : ""); }
    catch { setStatus("Couldn't make the picture"); }
  };

  return (
    <main className="sheet">
      <Bar><span>{dexNo(car)}</span><button className="round" onClick={share} aria-label="Share this card"><ShareIcon /></button></Bar>
      <p role="status" className="toast" data-on={!!status}>{status}</p>
      <Title car={car} />
      <div className="sheet-art" data-morph=""><CarArt car={car} paint={latest.paint.hex} title={`${car.make} ${car.model}`} /></div>
      <Rev car={car} hex={latest.paint.hex} />

      <section className="story">{car.facts.map((f) => <p key={f}>{f}</p>)}</section>
      <section className="lead"><h2>How to spot one</h2><p>{car.tell}</p></section>

      <section>
        <h2>The numbers</h2>
        <dl className="numbers">
          {(["hp", "top", "sprint", "kg"] as const).map((k) => {
            const s = stat(car, k, units), r = rank(car, k);
            return (
              <div key={k}>
                <dt>{s.label}</dt><dd>{s.value} <small>{s.unit}</small></dd>
                <span className="meter"><i style={{ width: `${Math.max(2, r * 100)}%`, background: latest.paint.hex }} /></span>
                <small>{verdictOn(k, r)}</small>
              </div>
            );
          })}
        </dl>
        <dl className="facts-list">
          <div><dt>Built</dt><dd>{car.years}{car.origin && `, ${ORIGIN[car.origin]}`}</dd></div>
          {setOf(car) && <div><dt>Set</dt><dd>{setOf(car)!.name}</dd></div>}
          <div><dt>Finish</dt><dd>{FINISH[car.rarity].name}. {FINISH[car.rarity].blurb}.</dd></div>
        </dl>
        <p className="quiet">Figures are for the {car.ref}.{car.offList && " This car isn't in the 151, so Claude wrote this page. Treat it as a good guess."}</p>
      </section>

      <section>
        <h2>Colours seen</h2>
        <ul className="chips">{PAINTS.map((p) => <li key={p.id} data-on={seen.has(p.id)} style={{ ["--c" as string]: seen.get(p.id) ?? p.hex }}><span />{p.name}</li>)}</ul>
      </section>

      <section>
        <h2>{mine.length === 1 ? "Your sighting" : `Your ${mine.length} sightings`}</h2>
        <div className="sightings" tabIndex={0} role="group" aria-label="Your cards">
          {mine.map((c, i) => (
            <figure key={c.id}>
              <PaintedCard car={car} hex={c.paint.hex} photo={c.photo} live={i === 0} />
              <figcaption>
                <b>{new Date(c.at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</b>
                {c.generation && <span>{c.generation}</span>}
                {c.farFromHome && <span>A long way from home</span>}
                {c.note && <span>{c.note}</span>}
                <button className="link" onClick={() => { setRemoving(c); dialog.current?.showModal(); }}>Remove</button>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <dialog ref={dialog} aria-labelledby="remove-title" onClose={() => { if (dialog.current?.returnValue === "yes" && removing) void removeCatch(removing.id); if (dialog.current) dialog.current.returnValue = ""; setRemoving(null); }}>
        <h2 id="remove-title">Remove this sighting?</h2>
        <p>The photo and its {removing?.xp ?? 0} XP go with it. {mine.length === 1 && "The car goes back to primer."}</p>
        <form method="dialog"><button className="btn" value="no" autoFocus>Keep it</button><button className="btn btn-ghost" value="yes">Remove</button></form>
      </dialog>
    </main>
  );
}

function verdictOn(k: "hp" | "top" | "sprint" | "kg", r: number) {
  const pc = Math.round(r * 100);
  const word = { hp: "More powerful", top: "Faster", sprint: "Quicker", kg: "Lighter" }[k];
  if (r >= 0.985) return `${word} than anything else in the dex`;
  if (pc === 0) return { hp: "The least powerful in the dex", top: "The slowest in the dex", sprint: "The slowest off the line", kg: "The heaviest in the dex" }[k];
  return `${word} than ${pc}% of the dex`;
}

/** Every dex needs a cry. */
function Rev({ car, hex }: { car: Car; hex: string }) {
  const engine = useRef<Engine | null>(null);
  const needle = useRef<HTMLElement>(null);
  const cooling = useRef(0);
  const [on, setOn] = useState(false);
  const ev = car.engine.layout === "EV";

  useEffect(() => () => { clearTimeout(cooling.current); engine.current?.stop(); }, []);

  const press = () => {
    clearTimeout(cooling.current);
    engine.current ??= startEngine(car, (r) => {
      if (needle.current) needle.current.style.transform = `scaleX(${r.toFixed(3)})`;
    });
    engine.current?.throttle(true);
    setOn(true);
    buzz(15);
  };
  const release = () => {
    if (!on) return;
    engine.current?.throttle(false);
    setOn(false);
    cooling.current = window.setTimeout(() => {
      engine.current?.stop();
      engine.current = null;
      if (needle.current) needle.current.style.transform = "scaleX(0)";
    }, 1600);
  };

  return (
    <button className="rev" data-on={on} style={{ ["--c" as string]: hex }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); press(); }}
      onPointerUp={release} onPointerCancel={release} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (!e.repeat && (e.key === " " || e.key === "Enter")) { e.preventDefault(); press(); } }}
      onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") release(); }} onBlur={release}>
      <span className="tach"><i ref={needle} /></span>
      <b>{ev ? "Hold to hum" : "Hold to rev"}</b>
      <span>{engineLabel(car)}</span>
    </button>
  );
}
