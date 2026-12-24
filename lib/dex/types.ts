export type Rarity = 1 | 2 | 3 | 4 | 5;

export type Layout =
  | "S1" | "I2" | "F2" | "I3" | "I4" | "I6"
  | "F4" | "F6" | "F12" | "V6" | "V8" | "V8F" | "V10" | "V12"
  | "W12" | "W16" | "R2" | "EV";

export type Boost = "" | "turbo" | "twin-turbo" | "quad-turbo" | "supercharged" | "hybrid" | "turbo hybrid" | "diesel";

export type Body =
  | "hatch" | "sedan" | "liftback" | "suv" | "boxy" | "pickup" | "van" | "mpv" | "kei"
  | "coupe" | "muscle" | "roadster" | "nine11" | "mid" | "wedge" | "wagon" | "micro"
  | "beetle" | "saloon" | "classicgt" | "seven" | "twocv" | "ds" | "robin" | "taxi"
  | "rickshaw" | "keitruck" | "modelt" | "cyber";

/** Where you would expect to see one in traffic. "WW" is worldwide. */
export type Region = "WW" | "EU" | "NA" | "IN" | "JP" | "AS" | "OC";

export type Origin =
  | "JP" | "DE" | "US" | "GB" | "FR" | "IT" | "IN" | "KR" | "SE" | "CZ" | "RO" | "CN" | "AT";

export interface Stats {
  /** Horsepower. */
  hp: number;
  /** Top speed, km/h. */
  top: number;
  /** 0–100 km/h in seconds. null: it never gets there, or nobody has bothered to time it. */
  sprint: number | null;
  /** Kerb weight, kg. */
  kg: number;
}

export interface Car {
  /** 1–151 for the core dex; 0 for off-list finds. */
  no: number;
  id: string;
  make: string;
  model: string;
  years: string;
  body: Body;
  origin: Origin | null;
  rarity: Rarity;
  engine: { layout: Layout; litres: number | null; boost: Boost };
  stats: Stats;
  /** The exact version the stats describe. */
  ref: string;
  /** [length, height] in mm: silhouettes are drawn to scale. */
  dim: [number, number];
  regions: Region[];
  facts: string[];
  /** The visual cue that gives it away. */
  tell: string;
  /** Extra guidance for the matcher when a name is ambiguous. */
  match?: string;
  offList?: true;
}

export interface CarSet {
  id: string;
  name: string;
  blurb: string;
  from: number;
  to: number;
}
