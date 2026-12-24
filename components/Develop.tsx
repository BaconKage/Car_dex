"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { smudge, toJpeg } from "@/lib/camera";
import { CARS, regionOfZone, type Car } from "@/lib/dex";
import { buzz } from "@/lib/feel";
import { dayOf, scoreCatch, type Score } from "@/lib/game";
import { back, go } from "@/lib/route";
import { sfx } from "@/lib/sound";
import { addCatch, dropUndeveloped, findCar, garage, keepForLater, removeCatch, type Catch } from "@/lib/store";
import { identify, IdentifyError, type Failure, type Found, type Rejected } from "@/lib/verdict";
import { CloseIcon } from "./Icons";
import { Reveal } from "./Reveal";

const REJECTED: Record<Rejected["reason"], { title: string; body: string }> = {
  screen: { title: "That's a picture of a car", body: "Screens, posters and magazines don't count. It has to be parked, or driving, right in front of you." },
  toy: { title: "Nice, but a bit small", body: "Toys and models don't go in the dex. The full-size one does." },
  nothing: { title: "No car in this one", body: "Get a car, van or pickup to fill most of the frame. Bikes, buses and lorries aren't in the dex yet." },
  unclear: { title: "Too blurry to call", body: "Get a little closer, or wait until it stops. The badge end of the car helps most." },
};

const FAILED: Record<Failure, { title: string; body: string; keep: boolean }> = {
  offline: { title: "No signal", body: "Keep the shot and it'll be waiting in your dex when you're back online.", keep: true },
  busy: { title: "That didn't go through", body: "The scanner didn't answer. Try again, or keep the shot for later.", keep: true },
  limit: { title: "Easy, tiger", body: "That's a lot of scans in a short time. Keep this shot and develop it a bit later.", keep: true },
  no_key: { title: "The scanner isn't set up", body: "Whoever runs this site needs to add an ANTHROPIC_API_KEY. You can keep the shot until then.", keep: true },
  bad_photo: { title: "That shot didn't survive", body: "Something went wrong with the picture. Take another.", keep: false },
};

/* The makes worth offering, most common in the dex first. */
const MAKES = (() => {
  const n = new Map<string, number>();
  for (const c of CARS) if (!c.make.includes("/")) n.set(c.make, (n.get(c.make) ?? 0) + (c.rarity <= 2 ? 3 : 1));
  return [...n.entries()].filter(([, k]) => k > 1).sort((a, b) => b[1] - a[1]).map(([m]) => m);
})();
const sameMake = (guess: string, car: Car) => {
  const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z]/g, "");
  const a = norm(guess), b = norm(car.make);
  return a.length > 1 && (a.includes(b) || b.includes(a));
};

type Phase =
  | { at: "reading" }
  | { at: "choose"; found: Found }
  | { at: "rejected"; reason: Rejected["reason"] }
  | { at: "failed"; why: Failure }
  | { at: "reveal"; found: Found; car: Car; entry: Catch; score: Score; saved: boolean };

interface Props {
  shot: HTMLCanvasElement;
  /** Set when this shot was waiting in the queue. */
  undevelopedId?: string;
  onAgain: () => void;
}

/** From a frozen frame to a painted card. */
export function Develop({ shot, undevelopedId, onAgain }: Props) {
  const url = useMemo(() => shot.toDataURL("image/jpeg", 0.7), [shot]);
  const [phase, setPhase] = useState<Phase>({ at: "reading" });
  const [found, setFound] = useState<Found | null>(null);
  const [guess, setGuess] = useState<string | null>(null);
  const [kept, setKept] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const request = useRef<AbortController | null>(null);

  const ask = useCallback(async (hint?: string) => {
    request.current?.abort();
    const ac = (request.current = new AbortController());
    setPhase({ at: "reading" });
    setFound(null);
    try {
      const v = await identify(await toJpeg(shot), hint, ac.signal);
      if (ac.signal.aborted) return;
      if (v.status === "rejected") {
        if (undevelopedId) void dropUndeveloped(undevelopedId);
        buzz([20, 60, 20]);
        setPhase({ at: "rejected", reason: v.reason });
      } else {
        setFound(v);
        sfx.rattle();
        buzz(15);
      }
    } catch (e) {
      if (ac.signal.aborted) return;
      setPhase({ at: "failed", why: e instanceof IdentifyError ? e.failure : "busy" });
    }
  }, [shot, undevelopedId]);

  useEffect(() => {
    void ask();
    return () => request.current?.abort();
  }, [ask]);

  const accept = useCallback(async (f: Found, carId: string) => {
    const car = f.offList?.id === carId ? f.offList : findCar(carId);
    if (!car) return;
    const { catches } = garage();
    const region = regionOfZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    const called = guess === null ? null : sameMake(guess, car);
    const at = Date.now(), day = dayOf(at);
    const score = scoreCatch(car, f.paint.id, called, region, catches, (id) => (id === car.id ? car : findCar(id)), day);

    const print = document.createElement("canvas");
    print.width = shot.width;
    print.height = shot.height;
    print.getContext("2d")!.drawImage(shot, 0, 0);
    smudge(print, f.smudge.map((b) => ({ x: b.x * print.width, y: b.y * print.height, w: b.w * print.width, h: b.h * print.height })));

    const own = f.carId === carId;
    const entry: Catch = {
      id: crypto.randomUUID(), carId: car.id, at, day, photo: await toJpeg(print, 0.82), paint: f.paint,
      generation: own ? f.generation : null, clues: own ? f.clues : [], note: f.note, calledIt: called,
      isNew: score.isNew, isNewPaint: score.isNewPaint, farFromHome: score.farFromHome, region, xp: score.xp,
      ...(f.demo ? { demo: true as const } : {}),
    };
    // Saved before the reveal, so closing the app mid-spray loses nothing.
    const saved = await addCatch(entry, car.offList ? car : undefined);
    if (undevelopedId) void dropUndeveloped(undevelopedId);
    setPhase({ at: "reveal", found: f, car, entry, score, saved });
  }, [guess, shot, undevelopedId]);

  const proceed = (f: Found) => {
    if (f.options.length > 1) setPhase({ at: "choose", found: f });
    else void accept(f, f.carId);
  };

  const keep = async () => {
    if (!undevelopedId) await keepForLater(await toJpeg(shot));
    setKept(true);
    go("dex", "", true);
  };

  if (phase.at === "reveal") {
    if (correcting) {
      return (
        <Correct
          onCancel={() => setCorrecting(false)}
          onSubmit={async (name) => {
            await removeCatch(phase.entry.id);
            setCorrecting(false);
            void ask(name);
          }}
        />
      );
    }
    return <Reveal car={phase.car} entry={phase.entry} score={phase.score} saved={phase.saved} guess={guess} onAgain={undevelopedId ? back : onAgain} onWrong={() => setCorrecting(true)} />;
  }

  return (
    <div className="booth develop" data-phase={phase.at}>
      <div className="finder-top">
        <button className="round" onClick={back} aria-label="Close"><CloseIcon /></button>
      </div>
      <div className="print" data-reading={phase.at === "reading" && !found}>
        <img src={url} alt="The shot you just took" />
        <i aria-hidden="true" />
      </div>

      {phase.at === "reading" && (
        <section className="call" aria-live="polite">
          <h1 data-heading tabIndex={-1}>{found ? (guess ? "Pens down." : "Last chance to call it") : guess ? `You say ${guess}` : "Call it. What make?"}</h1>
          <p>{found ? "The paint is mixed and ready." : guess ? "Checking the shape, the lights and the badge…" : "Beat the scanner for 50 XP."}</p>
          <div className="makes" data-locked={!!guess}>
            {MAKES.map((m) => (
              <button key={m} aria-pressed={guess === m} disabled={!!guess && guess !== m} onClick={() => { setGuess(m); sfx.tick(); buzz(10); }}>{m}</button>
            ))}
          </div>
          <button className="btn btn-red btn-wide" disabled={!found} onClick={() => found && proceed(found)}>{found ? "Show me" : "Reading the car…"}</button>
        </section>
      )}

      {phase.at === "choose" && (
        <section className="choose">
          <h1 data-heading tabIndex={-1}>It's one of these</h1>
          <p>We can't tell from this angle. You're the one standing next to it.</p>
          {phase.found.options.map((o) => (
            <button key={o.label} onClick={() => (o.carId ? void accept(phase.found, o.carId) : void ask(o.label))}>
              <strong>{o.label}</strong>
              <span>{o.tell}</span>
            </button>
          ))}
          <button className="btn btn-ghost" onClick={onAgain}>Take another shot</button>
        </section>
      )}

      {phase.at === "rejected" && (
        <section className="choose">
          <h1 data-heading tabIndex={-1}>{REJECTED[phase.reason].title}</h1>
          <p>{REJECTED[phase.reason].body}</p>
          <button className="btn btn-red" onClick={undevelopedId ? back : onAgain}>{undevelopedId ? "Back to the dex" : "Take another shot"}</button>
        </section>
      )}

      {phase.at === "failed" && (
        <section className="choose">
          <h1 data-heading tabIndex={-1}>{FAILED[phase.why].title}</h1>
          <p>{FAILED[phase.why].body}</p>
          {FAILED[phase.why].keep
            ? <><button className="btn btn-red" onClick={() => void ask()}>Try again</button><button className="btn btn-ghost" disabled={kept} onClick={() => void keep()}>Keep it for later</button></>
            : <button className="btn btn-red" onClick={onAgain}>Take another shot</button>}
        </section>
      )}
    </div>
  );
}

function Correct({ onCancel, onSubmit }: { onCancel: () => void; onSubmit: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <div className="booth booth-message">
      <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSubmit(name.trim()); }}>
        <h1 data-heading tabIndex={-1}>What is it, then?</h1>
        <p>We'll look at your photo again with that in mind.</p>
        <label className="field">Make and model
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus autoComplete="off" list="dex-names" />
        </label>
        <datalist id="dex-names">{CARS.map((c) => <option key={c.id} value={`${c.make} ${c.model}`} />)}</datalist>
        <button className="btn btn-red" disabled={!name.trim()}>Look again</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>It was right</button>
      </form>
    </div>
  );
}
