import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const base: IconProps = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

export const Icon = {
  Dashboard: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </svg>
  ),
  Speed: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <path d="M12 21a9 9 0 1 0-9-9" />
      <path d="M12 12l5-4" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </svg>
  ),
  Ping: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <path d="M3 12h3l3-8 4 16 3-8h5" />
    </svg>
  ),
  Buffer: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <path d="M3 7c3 0 3 4 6 4s3-4 6-4 3 4 6 4" />
      <path d="M3 17c3 0 3-4 6-4s3 4 6 4 3-4 6-4" />
    </svg>
  ),
  Wifi: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <path d="M5 12a10 10 0 0 1 14 0" />
      <path d="M8.5 15.5a5 5 0 0 1 7 0" />
      <circle cx="12" cy="19" r="1" fill="currentColor" />
      <path d="M2 8.5a14 14 0 0 1 20 0" />
    </svg>
  ),
  Brain: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <path d="M9 4a3 3 0 0 0-3 3v1a3 3 0 0 0-2 5 3 3 0 0 0 2 5v1a3 3 0 0 0 6 0V4a3 3 0 0 0-3 0z" />
      <path d="M15 4a3 3 0 0 1 3 3v1a3 3 0 0 1 2 5 3 3 0 0 1-2 5v1a3 3 0 0 1-6 0" />
      <path d="M9 12h.01M15 12h.01" />
    </svg>
  ),
  Settings: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  ),
  Play: (p: IconProps) => (
    <svg viewBox="0 0 24 24" fill="currentColor" {...p}>
      <path d="M8 5v14l11-7z" />
    </svg>
  ),
  Bolt: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />
    </svg>
  ),
  Wave: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <path d="M3 12c2 0 2-4 4-4s2 8 4 8 2-12 4-12 2 12 4 12 2-4 4-4" />
    </svg>
  ),
  Drop: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <path d="M12 2v6" />
      <path d="M5 12l7 8 7-8" />
      <path d="M5 12h14" />
    </svg>
  ),
  Buffer2: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <rect x="3" y="9" width="18" height="6" rx="1" />
      <path d="M7 9v6M11 9v6M15 9v6" />
    </svg>
  ),
  Server: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <rect x="3" y="4" width="18" height="6" rx="1.5" />
      <rect x="3" y="14" width="18" height="6" rx="1.5" />
      <circle cx="7" cy="7" r="0.5" fill="currentColor" />
      <circle cx="7" cy="17" r="0.5" fill="currentColor" />
    </svg>
  ),
  Robot: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <rect x="4" y="8" width="16" height="11" rx="2.5" />
      <path d="M12 8V5" />
      <circle cx="12" cy="4" r="1.5" fill="currentColor" />
      <circle cx="9" cy="13" r="1.2" fill="currentColor" />
      <circle cx="15" cy="13" r="1.2" fill="currentColor" />
      <path d="M9 16.5h6" />
      <path d="M2 13v3M22 13v3" />
    </svg>
  ),
  Logo: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} strokeWidth={2.2} {...p}>
      <path d="M4 14l4-4 3 3 5-7 4 6" />
      <circle cx="8" cy="10" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="16" cy="6" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  ),
  Bell: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
      <path d="M10 21a2 2 0 0 0 4 0" />
    </svg>
  ),
  Refresh: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
      <path d="M21 3v5h-5" />
    </svg>
  ),
  Down: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <path d="M12 4v16M5 13l7 7 7-7" />
    </svg>
  ),
  Up: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <path d="M12 20V4M5 11l7-7 7 7" />
    </svg>
  ),
  Globe: (p: IconProps) => (
    <svg viewBox="0 0 24 24" {...base} {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </svg>
  ),
} as const;

export type IconKey = keyof typeof Icon;
