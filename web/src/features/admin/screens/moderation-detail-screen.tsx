'use client';

import { useRef, useState } from 'react';

import {
  BackLink,
  Button,
  Content,
  ErrorState,
  LoadingState,
  Panel,
  PanelHeader,
  StatusBadge,
} from '@/components/admin';
import { useToast } from '@/components/ui/Toast';

import { getContentReport, resolveContentReport } from '../api/admin-moderation.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { adminErrorMessage } from '../lib/api-error';
import { formatDateTime } from '../lib/format';
import { adminLabel } from '../lib/admin-labels';
import type { ContentTargetType } from '../types/admin.types';

const allowedActions: Record<ContentTargetType, Array<'HIDE' | 'DELETE' | 'NONE'>> = {
  POST: ['HIDE', 'NONE'],
  REVIEW: ['HIDE', 'NONE'],
  COMMENT: ['DELETE', 'NONE'],
  PLACE_PHOTO: ['DELETE', 'NONE'],
};

const actionLabels = {
  HIDE: 'Ẩn nội dung',
  DELETE: 'Xóa nội dung',
  NONE: 'Không thay đổi nội dung',
} as const;

export function ModerationDetailScreen({ reportId }: { reportId: number }) {
  const toast = useToast();
  const [decision, setDecision] = useState<'RESOLVED' | 'DISMISSED'>('RESOLVED');
  const [action, setAction] = useState<'HIDE' | 'DELETE' | 'NONE'>('NONE');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const {
    data: detail,
    error,
    loading,
    refetch,
  } = useAdminQuery(`moderation:${reportId}`, (signal) => getContentReport(reportId, signal));
  const resolve = async () => {
    if (savingRef.current) return;
    if (!detail || !note.trim()) {
      toast.error('Vui lòng nhập ghi chú kết luận.');
      return;
    }
    const moderationAction = decision === 'DISMISSED' ? 'NONE' : action;
    savingRef.current = true;
    setSaving(true);
    try {
      const result = await resolveContentReport(reportId, decision, moderationAction, note.trim());
      toast.success(`Đã xử lý ${result.resolvedReportCount} báo cáo.`);
      refetch();
    } catch (mutationError) {
      toast.error(adminErrorMessage(mutationError));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (loading)
    return (
      <Content>
        <LoadingState variant="detail" label="Đang tải hồ sơ kiểm duyệt…" />
      </Content>
    );
  if (error)
    return (
      <Content>
        <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />
      </Content>
    );
  if (!detail) return null;
  const pending = detail.report.status === 'PENDING';
  const actions = allowedActions[detail.report.targetType];

  return (
    <Content className="space-y-4">
      <BackLink href="/admin/moderation" label="Kiểm duyệt nội dung / Chi tiết báo cáo" />
      <Panel>
        <div className="flex flex-col justify-between gap-3 p-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold">Chi tiết báo cáo nội dung</h1>
              <StatusBadge value={detail.report.status} />
              <StatusBadge value={detail.report.targetType} />
            </div>
            <p className="mt-1 text-xs text-slate-500">{formatDateTime(detail.report.createdAt)}</p>
          </div>
        </div>
      </Panel>
      <div className="grid gap-4 xl:grid-cols-[1fr_390px]">
        <div className="space-y-4">
          <Panel>
            <PanelHeader
              title={detail.target?.title ?? 'Nội dung bị báo cáo'}
              description={
                detail.target?.author
                  ? `${detail.target.author.fullName} · ${detail.target.author.email}`
                  : 'Không có thông tin tác giả'
              }
            />
            <div className="p-4">
              {detail.target?.imageUrl && (
                <div
                  className="mb-4 aspect-video rounded-lg bg-slate-100 bg-contain bg-center bg-no-repeat"
                  style={{ backgroundImage: `url(${detail.target.imageUrl})` }}
                />
              )}
              <div className="rounded-lg bg-slate-50 p-4 text-sm leading-6 text-slate-700">
                {detail.target?.content ?? 'Nội dung không có phần văn bản.'}
              </div>
              <div className="mt-3 flex gap-2">
                <StatusBadge value={detail.target?.status ?? 'UNKNOWN'} />
                {detail.target?.context && (
                  <span className="text-xs text-slate-500">{detail.target.context}</span>
                )}
              </div>
            </div>
          </Panel>
          <Panel>
            <PanelHeader
              title="Các báo cáo liên quan"
              description={`${detail.relatedReports.length} báo cáo cùng target`}
            />
            <div className="divide-y divide-slate-100">
              {detail.relatedReports.map((report) => (
                <div className="p-4 text-xs" key={report.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge value={report.reason} />
                      <StatusBadge value={report.status} />
                    </div>
                    <span className="text-slate-400">{formatDateTime(report.createdAt)}</span>
                  </div>
                  <p className="mt-2 text-slate-600">{report.note ?? 'Không có ghi chú'}</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {report.reporter.fullName} · {report.reporter.email}
                  </p>
                </div>
              ))}
            </div>
          </Panel>
          <Panel>
            <PanelHeader title="Lịch sử xử lý" />
            <div className="space-y-3 p-4">
              {detail.moderationHistory.length === 0 && (
                <p className="text-xs text-slate-500">Chưa có lịch sử quản trị.</p>
              )}
              {detail.moderationHistory.map((item) => (
                <div className="border-l-2 border-sky-300 pl-3 text-xs" key={item.id}>
                  <p className="font-semibold">{adminLabel(item.action)}</p>
                  <p className="mt-1 text-slate-500">
                    {item.reason} · {formatDateTime(item.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          </Panel>
        </div>
        <Panel className="h-fit overflow-hidden border-t-4 border-t-sky-600">
          <PanelHeader
            title="Quyết định kiểm duyệt"
            description="Áp dụng cho tất cả báo cáo đang chờ của cùng nội dung"
          />
          <div className="space-y-4 p-4">
            <label className="block text-xs font-semibold">
              Kết luận
              <select
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3"
                disabled={!pending || saving}
                onChange={(event) => {
                  const value = event.target.value as typeof decision;
                  setDecision(value);
                  if (value === 'DISMISSED') setAction('NONE');
                }}
                value={decision}
              >
                <option value="RESOLVED">Xác nhận báo cáo</option>
                <option value="DISMISSED">Bác báo cáo</option>
              </select>
            </label>
            <fieldset disabled={!pending || saving || decision === 'DISMISSED'}>
              <legend className="text-xs font-semibold">Hành động</legend>
              <div className="mt-2 space-y-2">
                {actions.map((item) => (
                  <label
                    className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-xs"
                    key={item}
                  >
                    <input
                      checked={action === item}
                      name="moderation-action"
                      onChange={() => setAction(item)}
                      type="radio"
                    />
                    {actionLabels[item]}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="block text-xs font-semibold">
              Ghi chú kết luận
              <textarea
                className="mt-1.5 min-h-32 w-full rounded-lg border border-slate-200 p-3"
                disabled={!pending || saving}
                maxLength={1000}
                onChange={(event) => setNote(event.target.value)}
                value={note}
              />
            </label>
            <Button className="w-full" disabled={!pending || saving} onClick={() => void resolve()}>
              {pending ? (saving ? 'Đang xử lý…' : 'Xác nhận xử lý') : 'Báo cáo đã được xử lý'}
            </Button>
          </div>
        </Panel>
      </div>
    </Content>
  );
}
