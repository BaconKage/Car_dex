"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DUEL_STATS, born, compare, decodeChallenge, encodeChallenge, houseHand, housePick, loaners, type DuelStat } from "@/lib/duel";
import { getCar, shortName, type Car } from "@/lib/dex";
import { buzz } from "@/lib/feel";
import { stat, summary } from "@/lib/game";
import { go } from "@/lib/route";
import { shareText } from "@/lib/share";
import { sfx, unlockAudio } from "@/lib/sound";
import { findCar, saveProfile, useGarage } from "@/lib/store";
import { BRAND } from "@/lib/brand";
import { CarArt } from "./CarArt";
import { FitText } from "./FitText";
import { CloseIcon } from "./Icons";

const LOANER_PAINT = "#c9cfd1";

export function Duel({ code }: { code: string }) {
  const challenge = useMemo(() => (code ? decodeChallenge(code) : null), [code]);
  const { catches, profile } = useGarage();
  const owned = useMemo(() => {
    const s = summary(catches, findCar);
    return [...s.latest.values()].map((c) => ({ car: getCar(c.carId), hex: c.paint.hex })).filter((o): o is { car: Car; hex: string } => !!o.car).sort((a, b) => b.car.rarity - a.car.rarity || b.car.stats.hp - a.car.stats.hp);
  }, [catches]);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [borrowed] = useState(() => loaners(5, owned.map((o) => o.car.id)));
  const [match, setMatch] = useState<{ mine: Car[]; theirs: Car[] } | null>(null);
  const [status, setStatus] = useState("");

  const ids = picked ?? owned.slice(0, 5).map((o) => o.car.id);
  const hand = [...ids.map((i) => getCar(i)!), ...borrowed].slice(0, 5);
  const paint = (c: Car) => owned.find((o) => o.car.id === c.id)?.hex ?? LOANER_PAINT;
  const rival = challenge?.name ?? "The House";

  if (match) {
    return (
      <Match key={match.theirs.map((c) => c.id).join()} mine={match.mine} theirs={match.theirs} rival={rival} paint={paint}
        onOver={(won) => void saveProfile(won ? { duelsWon: profile.duelsWon + 1 } : { duelsLost: profile.duelsLost + 1 })}
        onLeave={() => setMatch(null)} />
    );
  }

  const toggle = (id: string) => setPicked(ids.includes(id) ? ids.filter((i) => i !== id) : ids.length < 5 ? [...ids, id] : [...ids.slice(1), id]);
  const invite = async () => {
    const url = `${location.origin}/#/duel/${encodeURIComponent(encodeChallenge(profile.name || "A friend", hand))}`;
    const r = await shareText(`Beat my five cars on ${BRAND.name}:`, url);
    setStatus(r === "copied" ? "Link copied. Send it to someone." : "");
  };

  return (
    <main className="page">
      <header className="page-head">
        <FitText as="h1" max={92} heading>{challenge ? `${challenge.name}'s five` : "Duel"}</FitText>
        <p>{challenge ? `${challenge.name} has put up five cars. Beat them.` : "Five cars each. Pick a number, best one takes the round."}</p>
      </header>
      <section>
        <h2>Your five</h2>
        <ul className="hand">
          {hand.map((c) => (
            <li key={c.id}><CarArt car={c} paint={paint(c)} span={5300} /><span>{shortName(c)}</span>{!ids.includes(c.id) && <small>On loan</small>}</li>
          ))}
        </ul>
        {owned.length < 5 && <p>You need five of your own. Until then, the dealer lends you the rest.</p>}
      </section>
      <div className="actions">
        <button className="btn btn-red" onClick={() => { unlockAudio(); setMatch({ mine: [...hand].sort(() => Math.random() - 0.5), theirs: challenge ? [...challenge.hand].sort(() => Math.random() - 0.5) : houseHand(hand) }); }}>{challenge ? `Take on ${challenge.name}` : "Play the House"}</button>
        <button className="btn" onClick={invite}>Challenge a friend</button>
      </div>
      <p role="status" className="quiet">{status || (profile.duelsWon + profile.duelsLost > 0 ? `Won ${profile.duelsWon}, lost ${profile.duelsLost}` : "")}</p>
      {owned.length > 5 && (
        <section>
          <h2>Swap cars</h2>
          <div className="tiles">
            {owned.map(({ car, hex }) => (
              <button key={car.id} className="tile" data-found aria-pressed={ids.includes(car.id)} onClick={() => toggle(car.id)}>
                <span className="tile-art"><CarArt car={car} paint={hex} span={5300} /></span>
                <span className="tile-name">{shortName(car)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

function read(car: Car, s: DuelStat, units: "metric" | "imperial") {
  if (s === "age") return String(born(car));
  const v = stat(car, s, units);
  return v.unit ? `${v.value} ${v.unit}` : v.value;
}

function Match({ mine, theirs, rival, paint, onOver, onLeave }: { mine: Car[]; theirs: Car[]; rival: string; paint: (c: Car) => string; onOver: (won: boolean) => void; onLeave: () => void }) {
  const { units } = useGarage().profile;
  const [round, setRound] = useState(0);
  const [results, setResults] = useState<number[]>([]);
  const [turn, setTurn] = useState<"me" | "them">("me");
  const [chosen, setChosen] = useState<DuelStat | null>(null);
  const [shown, setShown] = useState(false);
  const reported = useRef(false);
  const [a, b] = [mine[round], theirs[round]];
  const over = results.length === 5 && !shown;
  const score = [results.filter((r) => r > 0).length, results.filter((r) => r < 0).length];

  const choose = (s: DuelStat) => {
    if (chosen) return;
    setChosen(s);
    sfx.tick();
    setTimeout(() => {
      const r = compare(a, b, s);
      setShown(true);
      setResults((x) => [...x, r]);
      buzz(r > 0 ? [20, 40, 40] : 60);
      if (r > 0) sfx.win(); else if (r < 0) sfx.lose();
    }, 550);
  };

  useEffect(() => {
    if (turn !== "them" || chosen || over) return;
    const t = setTimeout(() => choose(housePick(b)), 1300);
    return () => clearTimeout(t);
  });
  useEffect(() => {
    if (over && !reported.current) { reported.current = true; if (score[0] !== score[1]) onOver(score[0] > score[1]); }
  });

  const next = () => {
    const r = results[results.length - 1];
    setShown(false);
    setChosen(null);
    if (round < 4) { setRound(round + 1); if (r) setTurn(r > 0 ? "me" : "them"); }
  };

  if (over) {
    const won = score[0] > score[1], drew = score[0] === score[1];
    return (
      <main className="page">
        <header className="page-head">
          <FitText as="h1" max={132} heading>{`${score[0]}–${score[1]}`}</FitText>
          <p>{won ? `${rival} goes home on foot.` : drew ? "Nothing in it. Go again?" : `${rival} takes this one.`}</p>
        </header>
        <ol className="rounds">
          {mine.map((c, i) => <li key={c.id} data-won={results[i]}><span>{shortName(c)}</span><b>{results[i] > 0 ? "beat" : results[i] < 0 ? "lost to" : "tied with"}</b><span>{shortName(theirs[i])}</span></li>)}
        </ol>
        <div className="actions">
          <button className="btn btn-red" onClick={onLeave}>Go again</button>
          <button className="btn" onClick={() => go("scan")}>Find a better car</button>
        </div>
      </main>
    );
  }

  const r = shown ? results[results.length - 1] : null;
  return (
    <main className="page match">
      <h1 className="sr" data-heading tabIndex={-1}>Round {round + 1} against {rival}</h1>
      <div className="match-top">
        <ol className="pips" aria-label={`You ${score[0]}, ${rival} ${score[1]}`}>
          {mine.map((_, i) => <li key={i} data-r={results[i] ?? (i === round ? "now" : "")} />)}
        </ol>
        <button className="round" onClick={onLeave} aria-label="Leave the duel"><CloseIcon /></button>
      </div>
      <div className="fighter" data-result={r === null ? "" : -r}>
        <p>{rival}</p>
        <CarArt car={b} paint={shown ? paintFor(b) : null} span={5300} />
        <h2>{shown ? `${b.make} ${b.model}` : "Still in primer"}</h2>
      </div>
      <p className="match-status" role="status">
        {r !== null && chosen ? (r > 0 ? "You take it" : r < 0 ? `${rival} takes it` : "Dead heat")
          : chosen ? `${turn === "me" ? "You pick" : `${rival} picks`} ${DUEL_STATS.find((s) => s.id === chosen)!.label.toLowerCase()}`
          : turn === "me" ? "Your pick" : `${rival} is choosing…`}
      </p>
      <div className="fighter" data-result={r ?? ""}>
        <CarArt car={a} paint={paint(a)} span={5300} />
        <h2>{a.make} {a.model}</h2>
      </div>
      <ul className="duel-stats">
        {DUEL_STATS.map((s) => (
          <li key={s.id}>
            <button disabled={turn !== "me" || !!chosen} data-chosen={chosen === s.id} onClick={() => choose(s.id)}>
              <span>{s.id === "age" ? s.label : stat(a, s.id, units).label}<small>{s.wins}</small></span>
              <b>{read(a, s.id, units)}</b>
              {shown && chosen === s.id && <em>{read(b, s.id, units)}</em>}
            </button>
          </li>
        ))}
      </ul>
      <button className="btn btn-red btn-wide" onClick={next} disabled={!shown}>{round < 4 ? "Next round" : "Final score"}</button>
    </main>
  );
}

/** A plausible paint for a rival's car, always the same for a given model. */
function paintFor(car: Car) {
  const all = ["#C81F22", "#1F55B5", "#F1F2EF", "#1B1D20", "#F3C318", "#1F6B45", "#686E73", "#EE6A1C"];
  return all[car.no % all.length];
}
