import type { ReactNode, SVGProps } from 'react';

export type AdminIconName =
  | 'alert'
  | 'arrow-left'
  | 'bar-chart'
  | 'bell'
  | 'calendar'
  | 'card'
  | 'chart'
  | 'check'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'clock'
  | 'close'
  | 'dashboard'
  | 'download'
  | 'eye'
  | 'file'
  | 'filter'
  | 'history'
  | 'info'
  | 'logout'
  | 'lock'
  | 'unlock'
  | 'map-pin'
  | 'menu'
  | 'more'
  | 'photo'
  | 'refresh'
  | 'report'
  | 'search'
  | 'shield'
  | 'star'
  | 'trash'
  | 'user'
  | 'users'
  | 'wallet';

const paths: Record<AdminIconName, ReactNode> = {
  chart: <path d="M4 3v17h17M8 15v-4m5 4V7m5 8V4" />,
  lock: <path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2" />,
  unlock: <path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0M12 15v2" />,
  alert: (
    <path d="M12 9v4m0 4h.01M10.3 3.9 2.2 18a2 2 0 0 0 1.8 3h16a2 2 0 0 0 1.8-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
  ),
  'arrow-left': <path d="m15 18-6-6 6-6M9 12h10" />,
  'bar-chart': <path d="M4 20V10M10 20V4M16 20v-7M20 20H2" />,
  bell: <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />,
  calendar: <path d="M7 2v3m10-3v3M3 9h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z" />,
  card: <path d="M3 6h18v12H3zM3 10h18M7 15h4" />,
  check: <path d="m5 12 4 4L19 6" />,
  'chevron-down': <path d="m6 9 6 6 6-6" />,
  'chevron-left': <path d="m15 18-6-6 6-6" />,
  'chevron-right': <path d="m9 18 6-6-6-6" />,
  clock: <path d="M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  dashboard: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />,
  download: <path d="M12 3v12m0 0 5-5m-5 5-5-5M4 21h16" />,
  eye: (
    <>
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  file: <path d="M6 2h8l4 4v16H6zM14 2v5h5M9 13h6m-6 4h6" />,
  filter: <path d="M4 5h16l-6 7v6l-4 2v-8Z" />,
  history: <path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6m0-10h.01" />
    </>
  ),
  logout: <path d="M10 4H5v16h5m4-4 4-4-4-4m4 4H9" />,
  'map-pin': (
    <>
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  more: (
    <>
      <circle cx="5" cy="12" r="1" fill="currentColor" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
      <circle cx="19" cy="12" r="1" fill="currentColor" />
    </>
  ),
  photo: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m3 17 5-5 4 4 3-3 6 6" />
    </>
  ),
  refresh: (
    <path d="M20 6v5h-5M4 18v-5h5m10.5-2A8 8 0 0 0 6.2 5.2L4 7m16 10-2.2 1.8A8 8 0 0 1 4.5 13" />
  ),
  report: (
    <>
      <path d="M6 3h12l3 5-3 5H6L3 8Z" />
      <path d="M12 6v3m0 2h.01M12 13v8" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  shield: <path d="M12 2 4 5v6c0 5 3.5 9 8 11 4.5-2 8-6 8-11V5Zm-3 10 2 2 4-4" />,
  star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" />,
  trash: <path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20a6 6 0 0 1 12 0m2-15a3 3 0 0 1 0 6m0 3a6 6 0 0 1 4 6" />
    </>
  ),
  wallet: <path d="M3 6h16a2 2 0 0 1 2 2v11H3zM3 6l13-3v3m1 6h4" />,
};

export function AdminIcon({ name, ...props }: { name: AdminIconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
