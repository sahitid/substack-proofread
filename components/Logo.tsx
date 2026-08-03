/**
 * Brand mark: a proofreader's caret (the classic "insert here" symbol)
 * beneath a line of text, in Substack orange.
 */

export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="15" fill="#FF6719" />
      <path d="M16 20H48" stroke="white" strokeWidth="7" strokeLinecap="round" />
      <path d="M22 46L32 34L42 46" stroke="white" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Mark + wordmark lockup. `href` makes it a link (omit for a plain heading). */
export default function Logo({
  size = 28,
  textClassName = "text-2xl",
  href,
}: {
  size?: number;
  textClassName?: string;
  href?: string;
}) {
  const inner = (
    <>
      <LogoMark size={size} />
      <span className={`wordmark ${textClassName}`}>
        Proofread<span className="dot">.</span>
      </span>
    </>
  );

  return href ? (
    <a href={href} className="flex items-center gap-2">
      {inner}
    </a>
  ) : (
    <span className="flex items-center gap-2">{inner}</span>
  );
}
