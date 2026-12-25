import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useStudio } from './context';

/** A link to another studio screen, in the studio or in the demo. */
export function StudioLink({
  to,
  children,
  className,
  isCurrent
}: {
  to: string;
  children: ReactNode;
  className?: string;
  isCurrent?: boolean;
}) {
  const { base } = useStudio();
  return (
    <Link
      to={(to ? `${base}/${to}` : base) as '/dashboard'}
      className={className}
      activeOptions={{ exact: true }}
      aria-current={isCurrent ? 'page' : undefined}
    >
      {children}
    </Link>
  );
}
