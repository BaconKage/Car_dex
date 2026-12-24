"use client";

import { useEffect, useState } from "react";
import { isPhone, toCanvas } from "@/lib/camera";
import { back, go, useRoute, type Route } from "@/lib/route";
import { garage, load, useGarage } from "@/lib/store";
import { CarSheet } from "./CarSheet";
import { Develop } from "./Develop";
import { Dex } from "./Dex";
import { Duel } from "./Duel";
import { Hunts } from "./Hunts";
import { DexIcon, DuelIcon, HuntIcon, LicenceIcon } from "./Icons";
import { Landing, Welcome } from "./Landing";
import { Licence } from "./Licence";
import { Scanner } from "./Scanner";

const TABS: { name: Route["name"]; label: string; icon: () => React.ReactNode }[] = [
  { name: "dex", label: "Dex", icon: DexIcon },
  { name: "hunts", label: "Hunts", icon: HuntIcon },
  { name: "duel", label: "Duel", icon: DuelIcon },
  { name: "licence", label: "Licence", icon: LicenceIcon },
];

export function App() {
  const { ready, profile } = useGarage();
  const route = useRoute();
  const [phone, setPhone] = useState(true);

  useEffect(() => {
    setPhone(isPhone());
    void load();
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  if (!ready) return <div className="loading" />;

  // A friend's challenge link goes straight to the duel.
  const invited = route.name === "duel" && !!route.arg;
  if (!profile.welcomed && !invited) return phone ? <Welcome /> : <Landing />;
  if (route.name === "scan") return <Scanner />;
  if (route.name === "develop") return <DevelopLater key={route.arg} id={route.arg} />;

  return (
    <>
      {route.name === "dex" && <Dex />}
      {route.name === "hunts" && <Hunts />}
      {route.name === "duel" && <Duel key={route.arg} code={route.arg} />}
      {route.name === "licence" && <Licence />}
      {route.name === "car" ? <CarSheet key={route.arg} id={route.arg} /> : (
        <nav className="tabs" aria-label="Main">
          {TABS.slice(0, 2).map((t) => <Tab key={t.name} {...t} on={route.name === t.name} />)}
          <button className="tab-shutter" onClick={() => go("scan")} aria-label="Open the camera"><span /></button>
          {TABS.slice(2).map((t) => <Tab key={t.name} {...t} on={route.name === t.name} />)}
        </nav>
      )}
    </>
  );
}

function Tab({ name, label, icon: Icon, on }: (typeof TABS)[number] & { on: boolean }) {
  return <button aria-current={on ? "page" : undefined} onClick={() => !on && go(name)}><Icon />{label}</button>;
}

function DevelopLater({ id }: { id: string }) {
  const [shot, setShot] = useState<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const u = garage().undeveloped.find((k) => k.id === id);
    if (!u) { back(); return; }
    let gone = false;
    toCanvas(u.photo).then((c) => { if (!gone) setShot(c); }, back);
    return () => { gone = true; };
  }, [id]);
  return shot ? <Develop shot={shot} undevelopedId={id} onAgain={() => go("scan", "", true)} /> : <div className="booth" />;
}
