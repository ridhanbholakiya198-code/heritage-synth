import type { ReactNode } from 'react';

function Icon({ children, size = 22 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

type P = { size?: number };

export const CameraIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M4 8h3l1.6-2h6.8L17 8h3v11H4z" />
    <circle cx="12" cy="13" r="3.4" />
  </Icon>
);
export const ImageIcon = ({ size }: P) => (
  <Icon size={size}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5" />
  </Icon>
);
export const KeyIcon = ({ size }: P) => (
  <Icon size={size}>
    <circle cx="8" cy="12" r="3.6" />
    <path d="M11.6 12H21m-3 0v3m-3-3v2" />
  </Icon>
);
export const BackIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="m14.5 5.5-6.5 6.5 6.5 6.5" />
  </Icon>
);
export const InfoIcon = ({ size }: P) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 11v5M12 8v.01" />
  </Icon>
);
export const EyeIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="2.8" />
  </Icon>
);
export const EyeOffIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M3 3l18 18M10.2 6a9 9 0 0 1 1.8-.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.5 7.6A15.7 15.7 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 3.4-.7" />
  </Icon>
);
/** Four corner handles: "fit the instrument by hand". */
export const FitIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    <circle cx="12" cy="12" r="2.2" />
  </Icon>
);
export const SustainIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M3 12c2-6 4-6 6 0s4 6 6 0 4-6 6 0" />
  </Icon>
);
export const PlusIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);
export const MinusIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M5 12h14" />
  </Icon>
);
export const FlipIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M7 4v16m0 0-3-3m3 3 3-3M17 20V4m0 0-3 3m3-3 3 3" />
  </Icon>
);
export const CheckIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Icon>
);
export const UndoIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M9 7 4.5 11.5 9 16M5 11.5h9a5 5 0 0 1 0 10h-2" />
  </Icon>
);
