"use client";

import { useEffect, useMemo, useState } from "react";
import { PAINTS, inkOn } from "@/lib/art/paint";
import { dayOf, huntProgress, lastDays, streakOf, summary } from "@/lib/game";
import { go, openCar } from "@/lib/route";
import { huntText, shareText } from "@/lib/share";
import { findCar, useGarage } from "@/lib/store";
import { FitText } from "./FitText";
import { usePhoto } from "./PaintedCard";

export function Hunts() {
  const { catches } = useGarage();
  const [day, setDay] = useState(dayOf);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const check = () => setDay(dayOf());
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, []);

  const rows = huntProgress(day, catches, findCar);
  const done = rows.filter((r) => r.by).length;
  const streak = streakOf(catches, day);
  const s = useMemo(() => summary(catches, findCar), [catches]);
  const days = lastDays(14, day);
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  return (
    <main className="page">
      <header className="page-head">
        <FitText as="h1" max={92} heading>{done === 3 ? "Clean sweep" : "Today's hunt"}</FitText>
        <p>{date}. Everyone gets the same three.</p>
      </header>

      <ol className="hunts">
        {rows.map(({ hunt, by }) => {
          const car = by && findCar(by.carId);
          return (
            <li key={hunt.id} data-done={!!by} style={by ? { background: by.paint.hex, color: inkOn(by.paint.hex) } : undefined}>
              <div>
                <h2>{hunt.title}</h2>
                <p>{car ? `${car.make} ${car.model}` : hunt.hint}</p>
              </div>
              {car && by
                ? <Caught photo={by.photo} name={`${car.make} ${car.model}`} onOpen={() => openCar(car.id)} />
                : <span className="hunt-xp">{hunt.xp} XP</span>}
            </li>
          );
        })}
      </ol>
      <div className="actions">
        {done < 3 && <button className="btn btn-red" onClick={() => go("scan")}>Go hunting</button>}
        <button className="btn" onClick={async () => setStatus((await shareText(huntText(day, streak), location.origin)) === "copied" ? "Copied. Paste it anywhere." : "")}>Share today's result</button>
      </div>
      <p role="status" className="quiet">{status}</p>

      <section>
        <h2>{streak === 0 ? "Start a streak" : streak === 1 ? "One day down" : `${streak} days running`}</h2>
        <p>One car a day keeps it going. Miss a day and the handbrake holds it, once a week.</p>
        <ul className="fortnight" aria-label="Last 14 days">
          {days.map((k) => {
            const first = catches.find((c) => c.day === k);
            return <li key={k} data-today={k === day} title={k} style={first ? { background: first.paint.hex } : undefined}><span className="sr">{k}: {first ? "found a car" : "nothing"}</span></li>;
          })}
        </ul>
      </section>

      <section>
        <h2>Paint chart, {s.paints.size}/12</h2>
        <p>Most cars are white, grey or black. The rest take some finding.</p>
        <ul className="chips chips-big">{PAINTS.map((p) => <li key={p.id} data-on={s.paints.has(p.id)} style={{ ["--c" as string]: p.hex }}><span />{p.name}</li>)}</ul>
      </section>
    </main>
  );
}

function Caught({ photo, name, onOpen }: { photo: Blob; name: string; onOpen: () => void }) {
  const url = usePhoto(photo);
  return <button onClick={onOpen} aria-label={`Open ${name}`}>{url && <img src={url} alt="" />}</button>;
}
