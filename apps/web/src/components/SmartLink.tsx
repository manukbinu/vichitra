import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router';

/**
 * Link that routes in-app for site paths ("/kaal") and opens WhatsApp/Instagram/https
 * links in a new tab. `href` must already have passed safeHref() or a shared builder.
 */
export function SmartLink({
  href,
  children,
  ...rest
}: { href: string; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  if (href.startsWith('/') && !href.startsWith('//')) {
    return (
      <Link to={href} {...rest}>
        {children}
      </Link>
    );
  }
  const external = href.startsWith('https://');
  return (
    <a
      href={href}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      {...rest}
    >
      {children}
    </a>
  );
}
