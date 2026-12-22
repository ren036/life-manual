import type { ReactNode } from 'react';
export function PageHeading({
  title,
  description,
  eyebrow,
  action,
  count,
  unit,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  action?: ReactNode;
  count?: number;
  unit?: string;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <p className="page-eyebrow">{eyebrow}</p>}
        <div className="page-title-line">
          <h1>{title}</h1>
          {count !== undefined && (
            <span className="page-heading-count">
              {count} {unit}
            </span>
          )}
        </div>
        {description && <p className="page-description">{description}</p>}
      </div>
      {action}
    </div>
  );
}
