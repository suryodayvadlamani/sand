import Link from 'next/link';

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2 rounded-md text-lg font-bold tracking-tight"
    >
      <svg viewBox="0 0 32 32" aria-hidden className="size-7">
        <path d="M3 5h16a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4H10l-7 6z" className="fill-primary" />
        <path
          d="M26 11a3 3 0 0 1 3 3v15l-6-5h-8a3 3 0 0 1-3-3h7a7 7 0 0 0 7-7z"
          className="fill-accent"
        />
      </svg>
      Sanvad
    </Link>
  );
}
