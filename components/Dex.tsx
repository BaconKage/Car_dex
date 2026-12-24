"use client";

import { useMemo, useState } from "react";
import { CARS, SETS, shortName, type Car } from "@/lib/dex";
import { summary } from "@/lib/game";
import { go, lastCarOpened, openCar } from "@/lib/route";
import { findCar, useGarage, type Catch } from "@/lib/store";
import { CarArt } from "./CarArt";
import { FitText } from "./FitText";
import { PaintStrip } from "./PaintStrip";
import { usePhoto } from "./PaintedCard";

type Show = "all" | "found" | "missing";
const SHOW: Show[] = ["all", "found", "missing"];

export function Dex() {
  const { catches, undeveloped } = useGarage();
  const [show, setShow] = useState<Show>("all");
  const s = useMemo(() => summary(catches, findCar), [catches]);
  const offList = [...s.latest.values()].map((c) => findCar(c.carId)).filter((c): c is Car => !!c && !c.no);
  const keep = (c: Car) => show === "all" || s.latest.has(c.id) === (show === "found");
  const sets = SETS.map((t) => ({ ...t, cars: CARS.slice(t.from - 1, t.to) }));
  const nothing = show === "found" && s.latest.size === 0;

  return (
    <main className="page">
      <header className="dex-head">
        <FitText as="h1" max={124} heading className="dex-count">{`${s.core}/151`}</FitText>
        <PaintStrip latest={s.latest} />
        {s.core === 0
          ? <p>Every car starts in primer. Find one in the street and it gets its paint.</p>
          : <p>{151 - s.core} still in primer{s.offList ? `, plus ${s.offList} you found that aren't on the list` : ""}.</p>}
      </header>

      {undeveloped.length > 0 && (
        <section className="queue">
          <h2>{undeveloped.length === 1 ? "One shot to develop" : `${undeveloped.length} shots to develop`}</h2>
          <div>{undeveloped.map((u) => <Waiting key={u.id} id={u.id} photo={u.photo} />)}</div>
        </section>
      )}

      <div className="segments" role="group" aria-label="Show">
        {SHOW.map((k) => <button key={k} aria-pressed={show === k} onClick={() => setShow(k)}>{k[0].toUpperCase() + k.slice(1)}</button>)}
      </div>

      {nothing && <p className="empty">Nothing painted yet. There's probably a Corolla outside.</p>}

      {show !== "missing" && offList.length > 0 && (
        <section className="set">
          <header><h2>Off-list</h2><span>{offList.length}</span></header>
          <p>Not in the 151. Still yours.</p>
          <div className="tiles">{offList.map((c) => <Tile key={c.id} car={c} hit={s.latest.get(c.id)} />)}</div>
        </section>
      )}

      {sets.map((t) => {
        const cars = t.cars.filter(keep);
        if (!cars.length) return null;
        const have = t.cars.filter((c) => s.latest.has(c.id)).length;
        return (
          <section className="set" key={t.id}>
            <header><h2>{t.name}</h2><span aria-label={`${have} of ${t.cars.length} found`}>{have}/{t.cars.length}</span></header>
            <p>{have === t.cars.length ? "Complete. Every last one." : t.blurb}</p>
            <div className="tiles">{cars.map((c) => <Tile key={c.id} car={c} hit={s.latest.get(c.id)} />)}</div>
          </section>
        );
      })}
    </main>
  );
}

function Tile({ car, hit }: { car: Car; hit?: Catch }) {
  return (
    <button className="tile" data-found={!!hit} onClick={(e) => openCar(car.id, e.currentTarget.querySelector("[data-morph]"))}
      aria-label={`${car.make} ${car.model}, ${hit ? "found" : "not found yet"}`}>
      <span className="tile-art" data-morph="" style={lastCarOpened() === car.id ? { viewTransitionName: "car" } : undefined}>
        <CarArt car={car} paint={hit?.paint.hex} span={5300} />
      </span>
      <span className="tile-name">{car.no > 0 && <b>{String(car.no).padStart(3, "0")}</b>} {shortName(car)}</span>
    </button>
  );
}

function Waiting({ id, photo }: { id: string; photo: Blob }) {
  const url = usePhoto(photo);
  return <button onClick={() => go("develop", id)}>{url && <img src={url} alt="" />}<span>Develop</span></button>;
}
