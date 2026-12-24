const base = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export const DexIcon = () => <svg {...base}><path d="M3 15.5v-3.2l2.2-.8L8 7.5h6.4l3.4 3.8 3.2.9v3.3h-2M9 15.5h6M5 15.5H3" /><circle cx="7" cy="16" r="2" /><circle cx="17" cy="16" r="2" /></svg>;
export const HuntIcon = () => <svg {...base}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.5" /><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" /></svg>;
export const DuelIcon = () => <svg {...base}><rect x="3" y="4.5" width="9" height="13" rx="1.5" transform="rotate(-8 7.5 11)" /><rect x="12" y="6.5" width="9" height="13" rx="1.5" transform="rotate(8 16.5 13)" /></svg>;
export const LicenceIcon = () => <svg {...base}><rect x="2.5" y="5" width="19" height="14" rx="2" /><circle cx="8" cy="11" r="2" /><path d="M5 16c.5-1.7 1.6-2.4 3-2.4s2.500.7 3 2.400M14 10h4.500M14 14h4.500" /></svg>;
export const BackIcon = () => <svg {...base}><path d="M15 5l-7 7 7 7" /></svg>;
export const CloseIcon = () => <svg {...base}><path d="M5 5l14 14M19 5L5 19" /></svg>;
export const ShareIcon = () => <svg {...base}><path d="M12 15V3.500M7.500 7.500L12 3l4.500 4.500M5 12v7.500h14V12" /></svg>;
export const TorchIcon = ({ on }: { on: boolean }) => <svg {...base} fill={on ? "currentColor" : "none"}><path d="M13 2L5 14h6l-1 8 8-12h-6z" /></svg>;
export const TickIcon = () => <svg {...base} strokeWidth={3}><path d="M5 12.500l4.500 4.500L19 7" /></svg>;
