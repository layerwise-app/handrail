import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { Inline as InlineNode } from '~/markdown/types';

/** A link that stays in the app when it points at one of our pages. */
export function SmartLink({
  href,
  children,
  ...rest
}: {
  href: string;
  children: ReactNode;
  className?: string;
  onFocus?: () => void;
  onBlur?: () => void;
}) {
  if (/^\/(?!.*\.(md|xml|txt))/.test(href)) {
    const [path, hash] = href.split('#');
    return (
      <Link to={path as '/'} {...(hash ? { hash } : {})} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} {...rest}>
      {children}
    </a>
  );
}

export function Inline({ nodes }: { nodes: InlineNode[] }) {
  return nodes.map((node, i) => {
    switch (node.t) {
      case 'text':
        return <Unbroken key={i} text={node.v} />;
      case 'br':
        return <br key={i} />;
      case 'code':
        return <code key={i}>{node.v}</code>;
      case 'strong':
        return (
          <strong key={i}>
            <Inline nodes={node.c} />
          </strong>
        );
      case 'em':
        return (
          <em key={i}>
            <Inline nodes={node.c} />
          </em>
        );
      case 'link':
        return (
          <SmartLink key={i} href={node.href}>
            <Inline nodes={node.c} />
          </SmartLink>
        );
    }
  });
}

/** Keeps "O-ring" and part numbers such as "TW-C1" on 1 line. */
function Unbroken({ text }: { text: string }) {
  const parts = text.split(/\b([A-Z]{1,3}-[A-Za-z0-9]+)\b/);
  if (parts.length === 1) return text;
  return parts.map((part, i) =>
    i % 2 ? (
      <span key={i} className='whitespace-nowrap'>
        {part}
      </span>
    ) : (
      part
    )
  );
}
