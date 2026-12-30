import type { ReactNode } from 'react'

export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

export function Card({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <div id={id} className={cx('rounded-xl2 border border-line bg-surface card-shadow', className)}>{children}</div>
  )
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode
  tone?: 'neutral' | 'accent' | 'warn' | 'ok' | 'bad'
  className?: string
}) {
  const tones: Record<string, string> = {
    neutral: 'bg-bg text-muted border-line',
    accent: 'bg-accentsoft text-accent border-transparent',
    warn: 'bg-warnsoft text-warn border-transparent',
    ok: 'bg-oksoft text-ok border-transparent',
    bad: 'bg-badsoft text-bad border-transparent',
  }
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-5',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export function ChipButton({
  active,
  onClick,
  children,
}: {
  active?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors',
        active
          ? 'border-accent bg-accent text-accentink'
          : 'border-line bg-surface text-inksoft hover:border-accent hover:text-accent',
      )}
    >
      {children}
    </button>
  )
}

export function EmptyState({
  title,
  body,
  icon,
  action,
}: {
  title: string
  body: string
  icon?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl2 border border-dashed border-line bg-panel px-6 py-10 text-center">
      {icon ? <div className="text-muted">{icon}</div> : null}
      <div className="max-w-md">
        <p className="text-[15px] font-semibold text-ink">{title}</p>
        <p className="mt-1 text-[13px] leading-6 text-muted">{body}</p>
      </div>
      {action}
    </div>
  )
}

export function SectionHeading({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[19px] font-semibold leading-7 text-ink">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-[13px] leading-6 text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function PrimaryButton({
  children,
  onClick,
  type = 'button',
  disabled,
  className,
}: {
  children: ReactNode
  onClick?: () => void
  type?: 'button' | 'submit'
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'tap inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2 text-[14px] font-semibold text-accentink transition-opacity',
        disabled ? 'cursor-not-allowed opacity-50' : 'hover:opacity-90',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function SecondaryButton({
  children,
  onClick,
  disabled,
  className,
  title,
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  className?: string
  title?: string
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'tap inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2 text-[13px] font-medium text-inksoft transition-colors hover:border-accent hover:text-accent',
        disabled ? 'cursor-not-allowed opacity-50' : '',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] font-medium text-muted">{label}</span>
      {children}
    </label>
  )
}

export const inputClass =
  'w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] text-ink placeholder:text-muted focus:border-accent focus:outline-none'

/* ---------------- icons ---------------- */

type IconProps = { className?: string }

function svgProps(className?: string) {
  return {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: className ?? 'h-5 w-5',
    'aria-hidden': true,
  }
}

export const SearchIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4 4" />
  </svg>
)

export const GlobeIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5S9.6 5.8 12 3.5Z" />
  </svg>
)

export const SunIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4" />
  </svg>
)

export const MoonIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
  </svg>
)

export const MicIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
    <path d="M12 18v3" />
  </svg>
)

export const SparkIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9 12 3.5Z" />
    <path d="M18.5 16.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z" />
  </svg>
)

export const CloseIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
)

export const ChevronRight = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="m9 5 7 7-7 7" />
  </svg>
)

export const ChevronLeft = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="m15 5-7 7 7 7" />
  </svg>
)

export const PlusIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export const TrashIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6" />
  </svg>
)

export const DownloadIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M12 4v11m0 0 4-4m-4 4-4-4M4 19h16" />
  </svg>
)

export const UploadIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M12 20V9m0 0 4 4m-4-4-4 4M4 5h16" />
  </svg>
)

export const CheckIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="m5 12.5 4.5 4.5L19 7" />
  </svg>
)

export const XIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
)

export const ShuffleIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M4 7h4l8 10h4M4 17h4l2-2.5M16 7h4M17 4l3 3-3 3M17 14l3 3-3 3" />
  </svg>
)

export const RotateIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4" />
  </svg>
)

export const BookIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5Z" />
    <path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H19v3H6.5A2.5 2.5 0 0 1 4 20.5Z" />
  </svg>
)

export const CubeIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9L12 3Z" />
    <path d="M4 7.5 12 12l8-4.5M12 12v9" />
  </svg>
)

export const MuscleIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M5 15.5c0-2 .8-3.4 2.2-4.6C8.7 9.7 9.4 8.6 9.4 7c0-1 .6-1.7 1.5-1.7 1.1 0 1.8.8 1.8 2 0 1-.3 1.8-.8 2.6" />
    <path d="M12 9.9c1.6-1 3-1.4 4.4-1.4 1.7 0 2.9.9 3.4 2.4.4 1.3.1 2.7-.8 4.1-.9 1.4-2 2.6-3.4 3.5-1.4.9-3 1.3-4.7 1.3-2 0-3.5-.5-4.6-1.6" />
  </svg>
)

export const FolderIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h3.2l1.6 2h8.2a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7.5Z" />
  </svg>
)

export const CaseIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <rect x="3.5" y="7.5" width="17" height="12" rx="2.5" />
    <path d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5M12 12v4M10 14h4" />
  </svg>
)

export const CardsIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <rect x="3.5" y="6" width="12" height="14" rx="2" />
    <path d="M8 6V4.5A1.5 1.5 0 0 1 9.5 3h9A1.5 1.5 0 0 1 20 4.5v11a1.5 1.5 0 0 1-1.5 1.5H16" />
  </svg>
)

export const QuizIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M9.5 9.2A2.6 2.6 0 0 1 12 7.5c1.4 0 2.5.9 2.5 2.2 0 1.7-2.5 1.8-2.5 3.5" />
    <path d="M12 17h.01" />
  </svg>
)

export const NoteIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M6 3.5h8.5L19 8v12.5H6V3.5Z" />
    <path d="M14 3.5V8h5M9 12h7M9 15.5h5" />
  </svg>
)

export const InfoIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 11v5M12 8h.01" />
  </svg>
)

export const CloudIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M7.5 18.5A4 4 0 0 1 7 10.6a5 5 0 0 1 9.6-.9 3.6 3.6 0 0 1 .9 8.8H7.5Z" />
  </svg>
)

export const LockIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <rect x="4.5" y="10.5" width="15" height="9.5" rx="2" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
  </svg>
)

export const PanelIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
    <path d="M14.5 4.5v15" />
  </svg>
)

export const LayersIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="m12 3.5 8 4.2-8 4.3-8-4.3 8-4.2Z" />
    <path d="m4 12.2 8 4.3 8-4.3M4 16.4l8 4.3 8-4.3" />
  </svg>
)

export const ArrowRightIcon = ({ className }: IconProps) => (
  <svg {...svgProps(className)}>
    <path d="M4 12h15m0 0-5-5m5 5-5 5" />
  </svg>
)
