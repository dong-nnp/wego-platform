import Link from 'next/link';
import type { ReactNode } from 'react';

import type { AdminIconName } from './admin-icon';
import { AdminIcon } from './admin-icon';

export function PageHeader({
  eyebrow,
  title,
  description,
  icon,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  icon: AdminIconName;
  actions?: ReactNode;
}) {
  return (
    <section className="border-b border-slate-200/70 bg-white px-4 py-5 md:px-7">
      <div className="mx-auto flex max-w-[1500px] flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700">
            <AdminIcon className="size-6" name={icon} />
          </div>
          <div>
            {eyebrow && (
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky-700">
                {eyebrow}
              </p>
            )}
            <h1 className="text-xl font-bold tracking-tight text-slate-950 md:text-2xl">{title}</h1>
            <p className="mt-0.5 max-w-3xl text-xs leading-5 text-slate-500 md:text-sm">
              {description}
            </p>
          </div>
        </div>
        {actions && (
          <div className="grid w-full min-w-0 grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center lg:w-auto">
            {actions}
          </div>
        )}
      </div>
    </section>
  );
}

export function Content({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1500px] p-4 md:p-7 ${className}`}>{children}</div>;
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-slate-200/80 bg-white shadow-sm ${className}`}>
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center">
      <div>
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function FilterBar({
  children,
  className = 'lg:flex-row',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-2 border-b border-slate-100 p-3 ${className}`}>
      {children}
    </div>
  );
}

export function TableScroll({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto">{children}</div>;
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-sky-700"
      href={href}
    >
      <AdminIcon className="size-4" name="arrow-left" />
      {label}
    </Link>
  );
}
