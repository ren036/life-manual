import type { ReactNode } from 'react';
export function PageHeading({
  title,
  description,
  eyebrow,
  action,
  count,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  action?: ReactNode;
  count?: number;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <p className="page-eyebrow">{eyebrow}</p>}
        <div className="page-title-line">
          <h1>{title}</h1>
          {count !== undefined && <span className="page-heading-count">{count}</span>}
        </div>
        {description && <p className="page-description">{description}</p>}
      </div>
      {action}
    </div>
  );
}
