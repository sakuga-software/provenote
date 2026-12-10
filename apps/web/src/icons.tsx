const base = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export const Logo = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" {...base} strokeWidth={1.6}>
    <path d="M4 4.5h11l5 5V19a.5.5 0 0 1-.5.5h-15A.5.5 0 0 1 4 19z" />
    <path d="M15 4.5v5h5" />
    <path d="M7.5 15.5l3-3 2.2 2.2 1.3-1.3 2.5 2.1" />
  </svg>
);
export const Lock = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" {...base} strokeWidth={1.8}>
    <rect x="5" y="10.5" width="14" height="9.5" rx="1.5" />
    <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
  </svg>
);
export const Check = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" {...base} strokeWidth={2.2}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);
export const Alert = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" {...base} strokeWidth={2.2}>
    <path d="M12 7v6" />
    <path d="M12 17v.01" />
  </svg>
);
export const Info = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...base} strokeWidth={1.8}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5.5" />
    <path d="M12 7.5v.01" />
  </svg>
);
export const Chevron = ({ up }: { up: boolean }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...base} strokeWidth={1.8}>
    <path d={up ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />
  </svg>
);
export const Plus = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" {...base} strokeWidth={1.8}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const Download = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" {...base} strokeWidth={1.8}>
    <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
  </svg>
);
export const Upload = () => (
  <svg width="40" height="40" viewBox="0 0 24 24" {...base} strokeWidth={1.3}>
    <path d="M12 16V5M7 10l5-5 5 5M5 19h14" />
  </svg>
);
