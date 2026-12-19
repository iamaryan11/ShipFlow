interface IconProps {
  className?: string;
}

export function BrandMarkIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1.5"
        y="1.5"
        width="13"
        height="13"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.25"
      />
      <path
        d="M4.75 5.5L7.5 8L4.75 10.5M8.5 10.5H11.25"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function GridIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="5" height="5" stroke="currentColor" strokeWidth="1.25" />
      <rect x="9" y="2" width="5" height="5" stroke="currentColor" strokeWidth="1.25" />
      <rect x="2" y="9" width="5" height="5" stroke="currentColor" strokeWidth="1.25" />
      <rect x="9" y="9" width="5" height="5" stroke="currentColor" strokeWidth="1.25" />
    </svg>
  );
}

export function PlusSquareIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="12"
        height="12"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.25"
      />
      <path
        d="M8 5V11M5 8H11"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function LogOutIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M6.25 2.5H3.25C2.83579 2.5 2.5 2.83579 2.5 3.25V12.75C2.5 13.1642 2.83579 13.5 3.25 13.5H6.25"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="square"
      />
      <path
        d="M10.5 5L13.5 8L10.5 11M6.25 8H13"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function SidebarToggleIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2.5"
        width="12"
        height="11"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.25"
      />
      <path d="M5.75 2.5V13.5" stroke="currentColor" strokeWidth="1.25" />
    </svg>
  );
}

export function MenuIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M2.5 4H13.5M2.5 8H13.5M2.5 12H13.5"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function CloseIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function EyeIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M1.5 8C2.9 5.1 5.2 3.5 8 3.5C10.8 3.5 13.1 5.1 14.5 8C13.1 10.9 10.8 12.5 8 12.5C5.2 12.5 2.9 10.9 1.5 8Z"
        stroke="currentColor"
        strokeWidth="1.25"
      />
      <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.25" />
    </svg>
  );
}

export function EyeOffIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M2.25 2.25L13.75 13.75"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="square"
      />
      <path
        d="M6.4 3.7C6.9 3.57 7.44 3.5 8 3.5C10.8 3.5 13.1 5.1 14.5 8C13.94 9.16 13.2 10.14 12.32 10.88M9.9 12.16C9.3 12.38 8.66 12.5 8 12.5C5.2 12.5 2.9 10.9 1.5 8C2.1 6.77 2.9 5.73 3.86 4.96"
        stroke="currentColor"
        strokeWidth="1.25"
      />
    </svg>
  );
}
