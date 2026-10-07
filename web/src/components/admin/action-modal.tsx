'use client';

import type { ReactNode } from 'react';
import { useRef, useState } from 'react';

import { AdminIcon } from './admin-icon';
import { Button } from './controls';

export function ActionModal({
  open,
  title,
  description,
  target,
  confirmLabel = 'Xác nhận & Ghi nhật ký',
  danger = false,
  onClose,
  onConfirm,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  target?: string;
  confirmLabel?: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
  children?: ReactNode;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  if (!open) return null;
  const close = () => {
    if (submittingRef.current) return;
    setReason('');
    setError('');
    onClose();
  };
  const submit = async () => {
    if (submittingRef.current) return;
    if (!reason.trim()) {
      setError('Vui lòng nhập lý do để ghi nhận vào nhật ký quản trị.');
      return;
    }
    const submittedReason = reason.trim();
    setError('');
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onConfirm(submittedReason);
      setReason('');
    } catch {
      // Màn hình gọi API chịu trách nhiệm hiển thị lỗi; giữ nguyên lý do để người dùng thử lại.
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-busy={submitting}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-slate-50 px-5 py-4">
          <div className="flex gap-3">
            <span
              className={`grid size-9 place-items-center rounded-lg ${danger ? 'bg-rose-100 text-rose-700' : 'bg-sky-100 text-sky-700'}`}
            >
              <AdminIcon className="size-5" name={danger ? 'alert' : 'shield'} />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-950">{title}</h2>
              <p className="mt-0.5 text-xs text-slate-500">{description}</p>
            </div>
          </div>
          <button
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"
            disabled={submitting}
            onClick={close}
            type="button"
          >
            <AdminIcon className="size-4" name="close" />
          </button>
        </div>
        <div className="space-y-4 p-5">
          {target && (
            <div className="rounded-lg bg-slate-100 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Đối tượng thao tác
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{target}</p>
            </div>
          )}
          <fieldset className="space-y-4" disabled={submitting}>
            {children}
            <label className="block">
              <span className="text-xs font-semibold text-slate-800">
                Lý do thực hiện <b className="text-rose-600">*</b>
              </span>
              <textarea
                className={`mt-1.5 min-h-24 w-full resize-none rounded-lg border bg-slate-50 p-3 text-xs outline-none focus:bg-white focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 ${error ? 'border-rose-300 focus:ring-rose-100' : 'border-slate-200 focus:border-sky-400 focus:ring-sky-100'}`}
                maxLength={1000}
                onChange={(event) => {
                  setReason(event.target.value);
                  setError('');
                }}
                placeholder="Nhập lý do nghiệp vụ cụ thể..."
                value={reason}
              />
              {error && <span className="mt-1 block text-[11px] text-rose-600">{error}</span>}
              <span className="mt-1 block text-right text-[10px] text-slate-400">
                {reason.length}/1000
              </span>
            </label>
          </fieldset>
          <div className="flex items-start gap-2 rounded-lg bg-sky-50 p-3 text-[11px] leading-4 text-sky-800">
            <AdminIcon className="mt-0.5 size-4 shrink-0" name="info" />
            Lý do này sẽ được gửi đến backend và lưu trong nhật ký quản trị cùng kết quả thao tác.
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
          <Button disabled={submitting} onClick={close} variant="secondary">
            Hủy bỏ
          </Button>
          <Button
            disabled={submitting}
            onClick={() => void submit()}
            variant={danger ? 'danger' : 'primary'}
          >
            {submitting ? 'Đang xử lý…' : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
