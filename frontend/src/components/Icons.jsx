const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round'
};

export function IconSearch({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <circle cx="11" cy="11" r="7" {...base} />
      <path d="m20 20-3.2-3.2" {...base} />
    </svg>
  );
}

export function IconPlus({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M12 5v14M5 12h14" {...base} />
    </svg>
  );
}

export function IconMinus({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M5 12h14" {...base} />
    </svg>
  );
}

export function IconTrash({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M10 11v6M14 11v6" {...base} />
    </svg>
  );
}

export function IconPrint({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M7 8V3h10v5" {...base} />
      <path d="M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" {...base} />
      <rect x="7" y="14" width="10" height="7" rx="1.4" {...base} />
      <path d="M17.5 11.5h.01" {...base} strokeWidth="2.4" />
    </svg>
  );
}

export function IconEdit({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z" {...base} />
      <path d="m13.5 6.5 3 3" {...base} />
    </svg>
  );
}

export function IconSettings({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <circle cx="12" cy="12" r="3.2" {...base} />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6h.03A1.7 1.7 0 0 0 10.06 3V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15.1 4.6a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9v.03A1.7 1.7 0 0 0 20.97 10.06H21a2 2 0 1 1 0 4h-.09A1.7 1.7 0 0 0 19.4 15Z" {...base} />
    </svg>
  );
}

export function IconCash({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <rect x="2.5" y="6" width="19" height="12" rx="2.2" {...base} />
      <circle cx="12" cy="12" r="2.7" {...base} />
      <path d="M6 9.5v5M18 9.5v5" {...base} />
    </svg>
  );
}

export function IconBank({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M3 9.5 12 4l9 5.5M4 10v8M20 10v8M8 10v8M16 10v8M12 10v8M2 21h20" {...base} />
    </svg>
  );
}

export function IconCard({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <rect x="2.5" y="5" width="19" height="14" rx="2.6" {...base} />
      <path d="M2.5 10h19M6.5 15h4" {...base} />
    </svg>
  );
}

export function IconCheck({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="m4.5 12.5 4.7 4.7L19.5 6.8" {...base} strokeWidth="2.2" />
    </svg>
  );
}

export function IconClose({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="m6 6 12 12M18 6 6 18" {...base} strokeWidth="2" />
    </svg>
  );
}

export function IconRefresh({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M20 11a8 8 0 1 0-2.2 5.5M20 5v6h-6" {...base} />
    </svg>
  );
}

export function IconDownload({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 17v3h16v-3" {...base} />
    </svg>
  );
}

export function IconLock({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <rect x="4.5" y="10" width="15" height="11" rx="2.4" {...base} />
      <path d="M8 10V7.5a4 4 0 1 1 8 0V10M12 14.5v2.5" {...base} />
    </svg>
  );
}

export function IconEye({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" {...base} />
      <circle cx="12" cy="12" r="3" {...base} />
    </svg>
  );
}

export function IconEyeOff({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M3 3l18 18M10.6 6.1A9.7 9.7 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-2.8 3.4M6.2 6.9A16.6 16.6 0 0 0 2.5 12S6 18 12 18a9.4 9.4 0 0 0 4.2-1" {...base} />
    </svg>
  );
}

export function IconLogout({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M10 4H5a1.5 1.5 0 0 0-1.5 1.5v13A1.5 1.5 0 0 0 5 20h5M15 8l4 4-4 4M9 12h10" {...base} />
    </svg>
  );
}

export function IconChevron({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="m6 9 6 6 6-6" {...base} />
    </svg>
  );
}

export function IconCart({ size = 22, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M3 4h2.2l2.1 11h11.2l2-8H6.3" {...base} />
      <circle cx="9.5" cy="19" r="1.4" {...base} />
      <circle cx="17.5" cy="19" r="1.4" {...base} />
    </svg>
  );
}

export function IconReceipt({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M5 3h14v18l-2.3-1.6L14.4 21l-2.4-1.6L9.6 21l-2.3-1.6L5 21V3Z" {...base} />
      <path d="M8.5 8h7M8.5 12h7M8.5 16h4" {...base} />
    </svg>
  );
}

export function IconTrend({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M3 17.5 9 11l4 4 7.5-8M21 7v5h-5" {...base} />
    </svg>
  );
}

export function IconWallet({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h12a1.5 1.5 0 0 1 1.5 1.5V9" {...base} />
      <rect x="3.5" y="7.5" width="17" height="12" rx="2.4" {...base} />
      <path d="M16.5 13.5h2" {...base} strokeWidth="2.4" />
    </svg>
  );
}

export function IconUsers({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <circle cx="9" cy="8" r="3.2" {...base} />
      <path d="M3 20a6 6 0 0 1 12 0M16 5.5a3.2 3.2 0 0 1 0 6M17.5 20a5.8 5.8 0 0 0-2-4.4" {...base} />
    </svg>
  );
}

export function IconStore({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M4 9.5V20h16V9.5M3 9.5 5 4h14l2 5.5a3 3 0 0 1-5.5 1.7 3 3 0 0 1-5 0 3 3 0 0 1-5 0A3 3 0 0 1 3 9.5Z" {...base} />
      <path d="M9 20v-5h6v5" {...base} />
    </svg>
  );
}

export function IconWarning({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M12 3.5 21.5 20h-19L12 3.5Z" {...base} />
      <path d="M12 9.5v4.5M12 17.2h.01" {...base} strokeWidth="2.2" />
    </svg>
  );
}

export function IconLink({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M10 13.5a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7L11.5 6.3M14 10.5a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.3-1.3" {...base} />
    </svg>
  );
}

export function IconCalendar({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <rect x="3.5" y="5" width="17" height="16" rx="2.4" {...base} />
      <path d="M8 3v4M16 3v4M3.5 10h17" {...base} />
    </svg>
  );
}

export function IconBolt({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M13 2.5 5.5 13H11l-1 8.5L18.5 10H13l0-7.5Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconBell({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M18 8.5a6 6 0 1 0-12 0c0 6.5-2.6 6.5-2.6 8.5h17.2c0-2-2.6-2-2.6-8.5Z" {...base} />
      <path d="M10 20.5h4" {...base} />
    </svg>
  );
}

export function IconGrid({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" {...base} />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" {...base} />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" {...base} />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" {...base} />
    </svg>
  );
}

export function IconList({ size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M8.5 6h11.5M8.5 12h11.5M8.5 18h11.5" {...base} />
      <circle cx="4.5" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconHeadset({ size = 16, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M4 13a8 8 0 0 1 16 0" {...base} />
      <rect x="3" y="12.5" width="4" height="6" rx="1.6" {...base} />
      <rect x="17" y="12.5" width="4" height="6" rx="1.6" {...base} />
      <path d="M19 18.5v.8a2.2 2.2 0 0 1-2.2 2.2H13" {...base} />
    </svg>
  );
}

export function IconPin({ size = 16, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z" {...base} />
      <circle cx="12" cy="10" r="2.4" {...base} />
    </svg>
  );
}

export function IconKeyboard({ size = 16, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <rect x="2.5" y="6" width="19" height="12" rx="2.2" {...base} />
      <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M18 14h.01M9 14h6" {...base} />
    </svg>
  );
}

export function IconBag({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M5 8.5h14l-1.2 11.5H6.2L5 8.5Z" {...base} />
      <path d="M9 8.5V6.8a3 3 0 0 1 6 0v1.7" {...base} />
    </svg>
  );
}

export function IconBox({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M3.5 7.8 12 3.5l8.5 4.3v8.4L12 20.5l-8.5-4.3V7.8Z" {...base} />
      <path d="M3.5 7.8 12 12l8.5-4.2M12 12v8.5M7.8 5.7l8.5 4.3" {...base} />
    </svg>
  );
}

export function IconScooter({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <circle cx="5.5" cy="17.5" r="2.4" {...base} />
      <circle cx="18" cy="17.5" r="2.4" {...base} />
      <path d="M7.9 17.5h7.7M15 6.5h2.4l1.2 8.6M5.5 14.5h7l1.5-8h1.8M9.5 14.5l-1.2-3.5H5" {...base} />
    </svg>
  );
}

export function IconChair({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M7 4.5v8M17 4.5v8M5 12.5h14M6.5 12.5v7.5M17.5 12.5v7.5M9.5 16h5" {...base} />
    </svg>
  );
}

export function IconDish({ size = 36, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <circle cx="12" cy="12" r="6.6" {...base} />
      <circle cx="12" cy="12" r="3.5" {...base} />
      <path d="M3 4v4.4a2 2 0 0 0 4 0V4M5 4v16M19.5 4c-1.4 0-2.5 1.4-2.5 3.2V12h2.5V4ZM19.5 12v8" {...base} />
    </svg>
  );
}

export function IconHelp({ size = 16, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" {...base} />
      <path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5ZM8.5 7.5h7M8.5 11h4.5" {...base} />
    </svg>
  );
}

export function IconGift({ size = 16, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <rect x="3.5" y="8" width="17" height="4" rx="1.2" {...base} />
      <path d="M5.2 12v8h13.6v-8M12 8v12M12 8c-2.8 0-4.6-1-4.6-2.6C7.4 4 8.6 3.4 9.6 3.4 11.2 3.4 12 5.4 12 8Zm0 0c2.8 0 4.6-1 4.6-2.6 0-1.4-1.2-2-2.2-2C12.8 3.4 12 5.4 12 8Z" {...base} />
    </svg>
  );
}

export function IconOrderEmpty({ size = 64, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" {...rest}>
      <rect x="8" y="6" width="26" height="34" rx="4" fill="none" stroke="currentColor" strokeWidth="2.6" />
      <path d="M15 15h12M15 21h12M15 27h6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="34" cy="34" r="8.5" fill="#fff" stroke="currentColor" strokeWidth="2.6" />
      <path d="M34 29.8V34l2.8 1.8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconClock({ size = 16, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <circle cx="12" cy="12" r="8.5" {...base} />
      <path d="M12 7.5V12l3 1.8" {...base} />
    </svg>
  );
}

export function IconUser({ size = 16, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <circle cx="12" cy="8" r="3.6" {...base} />
      <path d="M5 19.5c.8-3.4 3.4-5.2 7-5.2s6.2 1.8 7 5.2" {...base} />
    </svg>
  );
}

export function IconNote({ size = 14, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <rect x="5" y="4" width="14" height="16" rx="2.2" {...base} />
      <path d="M8.5 9h7M8.5 12.5h7M8.5 16h4" {...base} />
    </svg>
  );
}

export function IconDisplay({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <rect x="3" y="4" width="18" height="12.5" rx="2" {...base} />
      <path d="M12 16.5v3M8.5 19.5h7" {...base} />
      <path d="M8 12.5l2.6-2.6 2 1.8 3.4-3.7" {...base} />
    </svg>
  );
}

export function IconMenu({ size = 20, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}>
      <path d="M4 6.5h16M4 12h16M4 17.5h16" {...base} />
    </svg>
  );
}
