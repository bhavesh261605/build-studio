export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="currentColor" className="text-primary" />
      <path d="M16 6.5 24 9.5v6.2c0 4.9-3.3 8.6-8 9.8-4.7-1.2-8-4.9-8-9.8V9.5l8-3Z" fill="none" stroke="var(--primary-foreground)" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="m12.3 16.2 2.6 2.6 5-5.2" fill="none" stroke="var(--success)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      <span className={`font-display text-base font-bold tracking-tight ${inverted ? "text-sidebar-primary" : "text-foreground"}`}>OfferTrust</span>
    </span>
  );
}
