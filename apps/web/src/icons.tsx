const base = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export const Logo = () => <img src="favicon.svg" width={32} height={32} alt="" />;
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
export const Info = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...base} strokeWidth={1.8}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5.5" />
    <path d="M12 7.5v.01" />
  </svg>
);
export const Disclosure = ({ open }: { open: boolean }) => (
  <svg className={`disclosure${open ? " disclosure-open" : ""}`} width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path d="M4 2.5 8.5 6 4 9.5Z" fill="currentColor" />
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
