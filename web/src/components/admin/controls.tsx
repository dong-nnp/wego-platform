'use client';

import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Children, cloneElement, isValidElement } from 'react';
import { adminLabel } from '@/features/admin/lib/admin-labels';
import { ADMIN_SEARCH_MAX_LENGTH } from '@/features/admin/lib/admin-search';

import type { AdminIconName } from './admin-icon';
import { AdminIcon } from './admin-icon';

export function Button({
  children,
  icon,
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: AdminIconName;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
}) {
  const variants = {
    primary: 'bg-sky-700 text-white hover:bg-sky-800 shadow-sm',
    secondary: 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm',
    ghost: 'text-slate-600 hover:bg-slate-100',
  };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
      {...props}
    >
      {icon && <AdminIcon className="size-4" name={icon} />}
      {children}
    </button>
  );
}

export function TextLink({
  children,
  href,
  icon,
}: {
  children: ReactNode;
  href: string;
  icon?: AdminIconName;
}) {
  return (
    <Link
      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-50"
      href={href}
    >
      {children}
      {icon && <AdminIcon className="size-3.5" name={icon} />}
    </Link>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder,
  maxLength = ADMIN_SEARCH_MAX_LENGTH,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  maxLength?: number;
}) {
  return (
    <label className="relative block min-w-0 flex-1">
      <AdminIcon
        className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
        name="search"
      />
      <input
        className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-2 focus:ring-sky-100"
        aria-label={placeholder}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value.slice(0, maxLength))}
        placeholder={placeholder}
        type="search"
        value={value}
      />
    </label>
  );
}

export function SelectField({
  value,
  onChange,
  children,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  label: string;
}) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        className="h-10 min-w-36 appearance-none rounded-lg border border-slate-200 bg-white py-0 pl-3 pr-8 text-xs font-medium text-slate-700 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        {Children.map(children, (child) => {
          if (
            !isValidElement<{ children?: ReactNode; value?: string }>(child) ||
            child.type !== 'option' ||
            typeof child.props.children !== 'string'
          )
            return child;
          return cloneElement(
            child,
            { value: child.props.value ?? child.props.children },
            adminLabel(child.props.children),
          );
        })}
      </select>
      <AdminIcon
        className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
        name="chevron-down"
      />
    </label>
  );
}
