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
  StatCard,
  StatusBadge,
} from '@/components/admin';
import { useToast } from '@/components/ui/Toast';

import { getClosureReport, resolveClosureReport } from '../api/admin-places.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { adminErrorMessage } from '../lib/api-error';
import { formatDateTime } from '../lib/format';
import { adminLabel } from '../lib/admin-labels';

type Decision = 'CLOSE_TEMPORARILY' | 'CLOSE_PERMANENTLY' | 'DISMISS';

export function ClosureReportDetailScreen({ reportId }: { reportId: number }) {
  const toast = useToast();
  const [decision, setDecision] = useState<Decision>('CLOSE_TEMPORARILY');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const {
    data: detail,
    error,
    loading,
    refetch,
  } = useAdminQuery(`closure:${reportId}`, (signal) => getClosureReport(reportId, signal));

  const submit = async () => {
    if (savingRef.current) return;
    if (!detail || !note.trim()) {
      toast.error('Vui lòng nhập ghi chú kết luận.');
      return;
    }
    const selectedDecision =
      detail.report.placeCache.businessStatus === 'CLOSED_PERMANENTLY' &&
      decision === 'CLOSE_TEMPORARILY'
        ? 'CLOSE_PERMANENTLY'
        : decision;
    savingRef.current = true;
    setSaving(true);
    try {
      const result = await resolveClosureReport(reportId, selectedDecision, note.trim());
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
        <LoadingState variant="detail" label="Đang tải hồ sơ đóng cửa…" />
      </Content>
    );
  if (error)
    return (
      <Content>
        <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />
      </Content>
    );
  if (!detail) return null;
  const place = detail.report.placeCache;
  const temporaryCount = detail.relatedReports.filter(
    (item) => item.reason === 'CLOSED_TEMPORARILY',
  ).length;
  const permanentCount = detail.relatedReports.filter(
    (item) => item.reason === 'CLOSED_PERMANENTLY',
  ).length;
  const pending = detail.report.status === 'PENDING';
  const permanentlyClosed = place.businessStatus === 'CLOSED_PERMANENTLY';
  const selectedDecision =
    permanentlyClosed && decision === 'CLOSE_TEMPORARILY' ? 'CLOSE_PERMANENTLY' : decision;

  return (
    <Content className="space-y-4">
      <BackLink href="/admin/closure-reports" label="Báo cáo đóng cửa / Chi tiết" />
      <Panel>
        <div className="flex flex-col justify-between gap-3 p-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold">{place.name}</h1>
              <StatusBadge value={detail.report.status} />
              <StatusBadge value={place.businessStatus ?? 'UNKNOWN'} />
            </div>
            <p className="mt-1 text-xs text-slate-500">{formatDateTime(detail.report.createdAt)}</p>
          </div>
        </div>
      </Panel>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          icon="report"
          label="Tổng báo cáo"
          note="Cùng địa điểm"
          value={detail.relatedReports.length}
        />
        <StatCard
          icon="clock"
          label="Đóng tạm thời"
          note="Ý kiến người dùng"
          value={temporaryCount}
        />
        <StatCard
          icon="alert"
          label="Đóng vĩnh viễn"
          note="Ý kiến người dùng"
          tone="red"
          value={permanentCount}
        />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1fr_390px]">
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Thông tin địa điểm" />
            <dl className="grid gap-4 p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Địa chỉ</dt>
                <dd className="mt-1 font-semibold">{place.formattedAddress ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Dữ liệu lưu trữ</dt>
                <dd className="mt-1">
                  <StatusBadge value={place.cacheStatus} />
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Cập nhật gần nhất</dt>
                <dd className="mt-1 font-semibold">{formatDateTime(place.lastUpdated)}</dd>
              </div>
            </dl>
          </Panel>
          <Panel>
            <PanelHeader title="Các báo cáo liên quan" />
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
                  <p className="mt-2 text-slate-600">{report.comment ?? 'Không có bình luận'}</p>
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
            title="Quyết định xử lý"
            description="Áp dụng cho tất cả báo cáo đang chờ của cùng địa điểm"
          />
          <div className="space-y-4 p-4">
            <label className="block text-xs font-semibold">
              Kết luận
              <select
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3"
                disabled={!pending || saving}
                onChange={(event) => setDecision(event.target.value as Decision)}
                value={selectedDecision}
              >
                <option disabled={permanentlyClosed} value="CLOSE_TEMPORARILY">
                  Đóng tạm thời
                </option>
                <option value="CLOSE_PERMANENTLY">Đóng vĩnh viễn</option>
                <option value="DISMISS">Bác báo cáo</option>
              </select>
              {permanentlyClosed && (
                <span className="mt-1.5 block text-[11px] font-normal leading-4 text-amber-700">
                  Địa điểm đã đóng vĩnh viễn nên không thể chuyển xuống trạng thái đóng tạm thời.
                </span>
              )}
            </label>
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
            <Button className="w-full" disabled={!pending || saving} onClick={() => void submit()}>
              {pending ? (saving ? 'Đang xử lý…' : 'Xác nhận xử lý') : 'Báo cáo đã được xử lý'}
            </Button>
          </div>
        </Panel>
      </div>
    </Content>
  );
}
