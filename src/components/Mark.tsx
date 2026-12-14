export function Mark() {
  return (
    <span className="brand-mark" aria-hidden>
      <svg viewBox="0 0 48 48" width="48" height="48">
        <rect width="48" height="48" rx="14" fill="#102033" />
        <circle cx="24" cy="24" r="11" fill="none" stroke="#5ce1ff" strokeWidth="2.4" />
        <ellipse cx="24" cy="24" rx="16" ry="6.5" fill="none" stroke="#9af3ff" strokeWidth="1.6" transform="rotate(-32 24 24)" />
        <circle cx="24" cy="24" r="2.6" fill="#e8fdff" />
      </svg>
    </span>
  )
}
