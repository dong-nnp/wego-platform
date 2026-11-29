'use client';

import { useState } from 'react';

import {
  AdminIcon,
  Content,
  RefreshButton,
  EmptyState,
  ErrorState,
  FilterBar,
  JsonBlock,
  LoadingState,
  PageHeader,
  Pagination,
  Panel,
  SearchField,
  SelectField,
  StatusBadge,
  TableScroll,
} from '@/components/admin';

import { listAdminAuditLogs } from '../api/admin-audit.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { adminErrorMessage } from '../lib/api-error';
import { formatDateTime } from '../lib/format';
import { adminLabel } from '../lib/admin-labels';

function localDayBoundary(date: string, endOfDay = false): string | undefined {
  if (!date) return undefined;
  const time = endOfDay ? '23:59:59.999' : '00:00:00.000';
  return new Date(`${date}T${time}`).toISOString();
}

const actions = [
  'USER_STATUS_CHANGED',
  'USER_CREDIT_ADJUSTED',
  'CONTENT_REPORTS_RESOLVED',
  'COMMUNITY_POST_STATUS_CHANGED',
  'PLACE_REVIEW_STATUS_CHANGED',
  'COMMENT_DELETED',
  'PLACE_PHOTO_DELETED',
  'PLACE_CURATION_CHANGED',
  'PLACE_CLOSURE_REPORTS_RESOLVED',
  'PLACE_FORCE_REFRESHED',
  'PAYMENT_SYNCED',
];
const targetTypes = [
  'USER',
  'COMMUNITY_POST',
  'PLACE_REVIEW',
  'COMMENT',
  'PLACE_PHOTO',
  'PLACE_CACHE',
  'PAYMENT',
];

export function AuditLogsScreen() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const deferredSearch = useDebouncedValue(search.trim());
  const [action, setAction] = useState('');
  const [targetType, setTargetType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const requestKey = JSON.stringify([
    'audit',
    page,
    pageSize,
    deferredSearch,
    action,
    targetType,
    from,
    to,
  ]);
  const { data, error, loading, fetching, refetch } = useAdminQuery(requestKey, (signal) =>
    listAdminAuditLogs(
      {
        page,
        limit: pageSize,
        search: deferredSearch || undefined,
        action: action || undefined,
        targetType: targetType || undefined,
        from: localDayBoundary(from),
        to: localDayBoundary(to, true),
      },
      signal,
    ),
  );
  const selected = data?.data.find((log) => log.id === selectedId) ?? null;

  return (
    <>
      <PageHeader
        actions={<RefreshButton fetching={fetching} onRefresh={refetch} />}
        description="Lịch sử bất biến của các thao tác quản trị đã được backend ghi nhận."
        icon="history"
        title="Nhật ký quản trị"
      />
      <Content>
        <Panel className="overflow-hidden">
          <FilterBar className="xl:flex-row">
            <SearchField
              placeholder="Tìm tên hoặc email quản trị viên…"
              value={search}
              onChange={(value) => {
                setSearch(value);
                setPage(1);
                setSelectedId(null);
              }}
            />
            <SelectField
              label="Hành động"
              onChange={(value) => {
                setAction(value);
                setPage(1);
              }}
              value={action}
            >
              <option value="">Tất cả hành động</option>
              {actions.map((value) => (
                <option key={value} value={value}>
                  {adminLabel(value)}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Loại đối tượng"
              onChange={(value) => {
                setTargetType(value);
                setPage(1);
              }}
              value={targetType}
            >
              <option value="">Tất cả đối tượng</option>
              {targetTypes.map((value) => (
                <option key={value} value={value}>
                  {adminLabel(value)}
                </option>
              ))}
            </SelectField>
            <label className="flex items-center gap-2 whitespace-nowrap text-xs font-semibold text-slate-500">
              Từ ngày
              <input
                className="h-10 min-w-0 rounded-lg border border-slate-200 px-3 text-xs"
                max={to || undefined}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setPage(1);
                }}
                type="date"
                value={from}
              />
            </label>
            <label className="flex items-center gap-2 whitespace-nowrap text-xs font-semibold text-slate-500">
              Đến ngày
              <input
                className="h-10 min-w-0 rounded-lg border border-slate-200 px-3 text-xs"
                min={from || undefined}
                onChange={(event) => {
                  setTo(event.target.value);
                  setPage(1);
                }}
                type="date"
                value={to}
              />
            </label>
          </FilterBar>
          {loading && <LoadingState label="Đang tải nhật ký quản trị…" />}
          {error && <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />}
          {data && data.data.length === 0 && (
            <EmptyState
              description="Không có nhật ký phù hợp với bộ lọc hiện tại."
              icon="history"
              title="Không có nhật ký"
            />
          )}
          {data && data.data.length > 0 && (
            <TableScroll>
              <table className="w-full min-w-[1040px] text-left text-xs">
                <thead className="bg-[#eef2ff] text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Thời gian</th>
                    <th className="px-4 py-3">Quản trị viên</th>
                    <th className="px-4 py-3">Hành động</th>
                    <th className="px-4 py-3">Đối tượng</th>
                    <th className="px-4 py-3">Lý do</th>
                    <th className="px-4 py-3 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.data.map((log) => (
                    <tr className="hover:bg-slate-50" key={log.id}>
                      <td className="px-4 py-3 text-slate-500">{formatDateTime(log.createdAt)}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{log.admin.fullName}</p>
                        <p className="text-[10px] text-slate-500">{log.admin.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={log.action} />
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold">{adminLabel(log.targetType)}</span>
                      </td>
                      <td className="max-w-sm px-4 py-3 text-slate-600">{log.reason}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          aria-label="Xem dữ liệu trước và sau"
                          className="rounded-lg p-2 text-sky-700 hover:bg-sky-50"
                          onClick={() => setSelectedId(log.id)}
                          type="button"
                        >
                          <AdminIcon className="size-4" name="eye" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          )}
          {data && (
            <Pagination
              onPageChange={setPage}
              pageSize={pageSize}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              page={data.meta.page}
              totalLabel={`Hiển thị ${data.data.length} trong ${data.meta.total} nhật ký`}
              totalPages={data.meta.totalPages}
            />
          )}
        </Panel>
        {selected && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
            <Panel className="max-h-[90vh] w-full max-w-4xl overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 p-4">
                <div>
                  <h2 className="font-bold">Chi tiết nhật ký quản trị</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {adminLabel(selected.action)} · {formatDateTime(selected.createdAt)}
                  </p>
                </div>
                <button
                  className="rounded-lg p-2 hover:bg-slate-100"
                  onClick={() => setSelectedId(null)}
                  type="button"
                >
                  <AdminIcon className="size-5" name="close" />
                </button>
              </div>
              <div className="grid gap-4 p-4 lg:grid-cols-2">
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase text-slate-500">
                    Trước thay đổi
                  </h3>
                  <JsonBlock value={selected.beforeData} />
                </div>
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase text-slate-500">Sau thay đổi</h3>
                  <JsonBlock value={selected.afterData} />
                </div>
              </div>
              <div className="border-t border-slate-100 p-4 text-xs">
                <strong>Lý do:</strong> {selected.reason}
              </div>
            </Panel>
          </div>
        )}
      </Content>
    </>
  );
}
