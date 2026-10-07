'use client';

import { useState } from 'react';

import {
  Content,
  EmptyState,
  ErrorState,
  FilterBar,
  LoadingState,
  PageHeader,
  Pagination,
  Panel,
  SearchField,
  SelectField,
  StatusBadge,
  TableScroll,
  TextLink,
} from '@/components/admin';

import { listClosureReports } from '../api/admin-places.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { adminErrorMessage } from '../lib/api-error';
import { formatDateTime } from '../lib/format';
import type { ClosureReportReason, ReportStatus } from '../types/admin.types';

export function ClosureReportsScreen() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const deferredSearch = useDebouncedValue(search.trim());
  const [status, setStatus] = useState<ReportStatus>('PENDING');
  const [reason, setReason] = useState<ClosureReportReason | ''>('');
  const [sort, setSort] = useState<'most_reported' | 'newest' | 'oldest'>('most_reported');
  const requestKey = `closures:${page}:${pageSize}:${deferredSearch}:${status}:${reason}:${sort}`;
  const { data, error, loading, refetch } = useAdminQuery(requestKey, (signal) =>
    listClosureReports(
      {
        page,
        limit: pageSize,
        search: deferredSearch || undefined,
        status,
        reason: reason || undefined,
        sort,
      },
      signal,
    ),
  );

  return (
    <>
      <PageHeader
        description="Báo cáo được nhóm theo địa điểm. Số lượng và báo cáo mới nhất chỉ tính các báo cáo khớp bộ lọc hiện tại."
        icon="report"
        title="Báo cáo đóng cửa"
      />
      <Content>
        <Panel className="overflow-hidden">
          <FilterBar className="xl:flex-row">
            <SearchField
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder="Tìm tên địa điểm, địa chỉ hoặc email người báo cáo…"
              value={search}
            />
            <SelectField
              label="Trạng thái"
              onChange={(value) => {
                setStatus(value as ReportStatus);
                setPage(1);
              }}
              value={status}
            >
              <option>PENDING</option>
              <option>RESOLVED</option>
              <option>DISMISSED</option>
            </SelectField>
            <SelectField
              label="Lý do"
              onChange={(value) => {
                setReason(value as ClosureReportReason | '');
                setPage(1);
              }}
              value={reason}
            >
              <option value="">Tất cả lý do</option>
              <option>CLOSED_TEMPORARILY</option>
              <option>CLOSED_PERMANENTLY</option>
            </SelectField>
            <SelectField
              label="Sắp xếp"
              onChange={(value) => {
                setSort(value as typeof sort);
                setPage(1);
              }}
              value={sort}
            >
              <option value="most_reported">Nhiều báo cáo nhất</option>
              <option value="newest">Mới nhất</option>
              <option value="oldest">Cũ nhất</option>
            </SelectField>
          </FilterBar>
          {loading && <LoadingState label="Đang tải báo cáo đóng cửa…" />}
          {error && <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />}
          {data && data.data.length === 0 && (
            <EmptyState
              description="Không có báo cáo phù hợp với bộ lọc hiện tại."
              icon="report"
              title="Không có báo cáo"
            />
          )}
          {data && data.data.length > 0 && (
            <TableScroll>
              <table className="w-full min-w-[980px] text-left text-xs">
                <thead className="bg-[#eef2ff] text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Địa điểm</th>
                    <th className="px-4 py-3">Trạng thái hiện tại</th>
                    <th className="px-4 py-3">Báo cáo khớp bộ lọc</th>
                    <th className="px-4 py-3">Theo lý do</th>
                    <th className="px-4 py-3">Báo cáo khớp gần nhất</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.data.map((group) => (
                    <tr
                      className="hover:bg-slate-50"
                      key={group.place?.id ?? group.latestReport?.id}
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {group.place?.name ?? 'Địa điểm đã bị xóa'}
                        </p>
                        <p className="mt-1 max-w-xs truncate text-[11px] text-slate-500">
                          {group.place?.formattedAddress ?? '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={group.place?.businessStatus ?? 'UNKNOWN'} />
                      </td>
                      <td className="px-4 py-3 text-lg font-bold">{group.reportCount}</td>
                      <td className="px-4 py-3 text-slate-600">
                        Tạm thời: {group.reasonCounts.CLOSED_TEMPORARILY} · Vĩnh viễn:{' '}
                        {group.reasonCounts.CLOSED_PERMANENTLY}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {formatDateTime(group.latestReportedAt)}
                        {group.latestReport?.reporter && (
                          <div className="mt-1 text-[11px]">
                            <p>{group.latestReport.reporter.fullName}</p>
                            <p>{group.latestReport.reporter.email}</p>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {group.latestReport && (
                          <TextLink href={`/admin/closure-reports/${group.latestReport.id}`}>
                            Chi tiết
                          </TextLink>
                        )}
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
              totalLabel={`Hiển thị ${data.data.length} trong ${data.meta.total} địa điểm có báo cáo`}
              totalPages={data.meta.totalPages}
            />
          )}
        </Panel>
      </Content>
    </>
  );
}
