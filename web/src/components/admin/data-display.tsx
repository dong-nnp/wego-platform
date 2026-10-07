import Image from 'next/image';
import { adminDisplayData, adminLabel } from '@/features/admin/lib/admin-labels';

import type { AdminIconName } from './admin-icon';
import { AdminIcon } from './admin-icon';

export function StatCard({
  label,
  value,
  note,
  icon,
  tone = 'blue',
}: {
  label: string;
  value: string | number;
  note: string;
  icon: AdminIconName;
  tone?: 'blue' | 'green' | 'red' | 'amber' | 'slate';
}) {
  const tones = {
    blue: 'bg-sky-50 text-sky-700',
    green: 'bg-emerald-50 text-emerald-700',
    red: 'bg-rose-50 text-rose-700',
    amber: 'bg-amber-50 text-amber-700',
    slate: 'bg-slate-100 text-slate-700',
  };
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-950">{value}</p>
        </div>
        <span className={`grid size-9 place-items-center rounded-lg ${tones[tone]}`}>
          <AdminIcon className="size-5" name={icon} />
        </span>
      </div>
      <p className="mt-2 text-[11px] leading-4 text-slate-500">{note}</p>
    </div>
  );
}

export function StatusBadge({ value }: { value: string }) {
  const green = ['ACTIVE', 'SUCCESS', 'VALID', 'OPERATIONAL', 'RESOLVED'];
  const red = ['BANNED', 'FAILED', 'CLOSED_PERMANENTLY', 'DELETE'];
  const amber = ['PENDING', 'EXPIRED', 'CLOSED_TEMPORARILY', 'HIDDEN'];
  const blue = ['ADMIN', 'MODERATOR', 'CURATED', 'HIDE'];
  const cls = green.includes(value)
    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
    : red.includes(value)
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : amber.includes(value)
        ? 'border-amber-200 bg-amber-50 text-amber-700'
        : blue.includes(value)
          ? 'border-sky-200 bg-sky-50 text-sky-700'
          : 'border-slate-200 bg-slate-100 text-slate-600';
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold ${cls}`}
    >
      {adminLabel(value)}
    </span>
  );
}

export function Avatar({ src, name, size = 36 }: { src?: string; name: string; size?: number }) {
  if (!src)
    return (
      <span
        className="grid shrink-0 place-items-center rounded-full bg-sky-100 text-xs font-bold text-sky-700"
        style={{ height: size, width: size }}
      >
        {name.split(' ').at(-1)?.charAt(0)}
      </span>
    );
  return (
    <Image
      alt={name}
      className="shrink-0 rounded-full object-cover"
      height={size}
      src={src}
      width={size}
    />
  );
}

export function Pagination({
  totalLabel = 'Danh sách dữ liệu',
  page = 1,
  totalPages = 1,
  onPageChange,
  pageSize = 20,
  onPageSizeChange,
}: {
  totalLabel?: string;
  page?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
  pageSize?: number;
  onPageSizeChange?: (size: number) => void;
}) {
  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-xs text-slate-500 sm:flex-row">
      <span>{totalLabel}</span>
      <div className="flex items-center gap-1">
        {onPageSizeChange && (
          <label className="mr-3 flex items-center gap-2">
            Dòng mỗi trang
            <select
              className="rounded border border-slate-200 bg-white p-1.5"
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
            >
              {[5, 10, 15, 20].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          className="rounded p-1.5 hover:bg-white disabled:opacity-40"
          disabled={page <= 1}
          onClick={() => onPageChange?.(page - 1)}
          type="button"
        >
          <AdminIcon className="size-4" name="chevron-left" />
        </button>
        <button className="size-7 rounded bg-sky-700 font-bold text-white" type="button">
          {page}
        </button>
        <span className="px-2">/ {Math.max(totalPages, 1)}</span>
        <button
          className="rounded p-1.5 hover:bg-white disabled:opacity-40"
          disabled={page >= totalPages}
          onClick={() => onPageChange?.(page + 1)}
          type="button"
        >
          <AdminIcon className="size-4" name="chevron-right" />
        </button>
      </div>
    </div>
  );
}

export function LoadingState({ label = 'Đang tải dữ liệu…' }: { label?: string }) {
  return (
    <div className="flex min-h-56 items-center justify-center gap-3 p-8 text-sm text-slate-500">
      <span className="size-5 animate-spin rounded-full border-2 border-slate-200 border-t-sky-600" />
      {label}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center p-8 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-rose-50 text-rose-600">
        <AdminIcon className="size-6" name="alert" />
      </span>
      <h3 className="mt-3 text-sm font-bold text-slate-800">Không tải được dữ liệu</h3>
      <p className="mt-1 max-w-md text-xs leading-5 text-slate-500">{message}</p>
      {onRetry && (
        <button
          className="mt-4 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
          onClick={onRetry}
          type="button"
        >
          Thử lại
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon = 'search',
}: {
  title: string;
  description: string;
  icon?: AdminIconName;
}) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center p-8 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-slate-100 text-slate-400">
        <AdminIcon className="size-6" name={icon} />
      </span>
      <h3 className="mt-3 text-sm font-bold text-slate-800">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-5 text-slate-500">{description}</p>
    </div>
  );
}

export function JsonBlock({ value }: { value: Record<string, unknown> | null }) {
  return (
    <pre className="overflow-x-auto rounded-lg bg-[#182338] p-3 text-[11px] leading-5 text-emerald-300">
      {JSON.stringify(adminDisplayData(value), null, 2)}
    </pre>
  );
}
