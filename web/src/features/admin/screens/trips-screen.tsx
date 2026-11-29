'use client';

import { useState } from 'react';

import {
  Avatar,
  Content,
  EmptyState,
  ErrorState,
  ExcelExportButton,
  FilterBar,
  LoadingState,
  PageHeader,
  Pagination,
  Panel,
  SearchField,
  SelectField,
  TableScroll,
} from '@/components/admin';

import { listAdminTrips } from '../api/admin-trips.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { buildTripExportColumns } from '../lib/admin-export-columns';
import { adminErrorMessage } from '../lib/api-error';
import { formatDateTime, formatVnd, maskEmail, maskName } from '../lib/format';
import type { TripStatus } from '../types/admin.types';

const tripStatusBadge: Record<TripStatus, { label: string; cls: string }> = {
  DRAFT: { label: 'Bản nháp', cls: 'bg-sky-50 text-sky-700' },
  PLANNING: { label: 'Đang lên lịch', cls: 'bg-emerald-50 text-emerald-700' },
  COMPLETED: { label: 'Hoàn thành', cls: 'bg-indigo-50 text-indigo-700' },
  GENERATING: { label: 'Đang tạo AI', cls: 'bg-amber-50 text-amber-700' },
  GENERATION_FAILED: { label: 'Tạo lỗi', cls: 'bg-rose-50 text-rose-700' },
  CANCELLED: { label: 'Đã hủy', cls: 'bg-slate-100 text-slate-600' },
};

export function TripsScreen() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const deferredSearch = useDebouncedValue(search.trim());
  const [status, setStatus] = useState<TripStatus | ''>('');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [maskSensitive, setMaskSensitive] = useState(false);

  const requestKey = `trips:${page}:${pageSize}:${deferredSearch}:${status}:${sort}`;
  const { data, error, loading, refetch } = useAdminQuery(requestKey, (signal) =>
    listAdminTrips(
      {
        page,
        limit: pageSize,
        search: deferredSearch || undefined,
        status: status || undefined,
        sort,
      },
      signal,
    ),
  );

  return (
    <>
      <PageHeader
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMaskSensitive((prev) => !prev)}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                maskSensitive
                  ? 'border-sky-600 bg-sky-50 text-sky-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {maskSensitive ? 'Đang ẩn thông tin nhạy cảm' : 'Ẩn thông tin (Chụp báo cáo)'}
            </button>
            <ExcelExportButton
              columns={buildTripExportColumns(maskSensitive)}
              filename={maskSensitive ? 'wego-lich-trinh-ai-bao-cao' : 'wego-lich-trinh-ai'}
              sheetName="Lịch trình AI"
              disabled={loading || !data?.meta.total || search.trim() !== deferredSearch}
              filters={{
                'Tìm kiếm': deferredSearch || null,
                'Trạng thái': status || null,
                'Sắp xếp': sort,
                'Ẩn PII': maskSensitive ? 'Có' : null,
              }}
              getPage={(exportPage, limit, signal) =>
                listAdminTrips(
                  {
                    page: exportPage,
                    limit,
                    search: deferredSearch || undefined,
                    status: status || undefined,
                    sort,
                  },
                  signal,
                )
              }
            />
          </div>
        }
        description="Danh sách các lịch trình du lịch do người dùng tạo bằng tính năng AI của WeGo."
        icon="calendar"
        title="Lịch trình AI"
      />
      <Content>
        <Panel className="overflow-hidden">
          <FilterBar>
            <SearchField
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder="Tìm tên lịch trình, tên hoặc email người tạo…"
              value={search}
            />
            <SelectField
              label="Trạng thái"
              onChange={(value) => {
                setStatus(value as TripStatus | '');
                setPage(1);
              }}
              value={status}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="DRAFT">Bản nháp</option>
              <option value="PLANNING">Đang lên lịch</option>
              <option value="COMPLETED">Hoàn thành</option>
              <option value="GENERATING">Đang tạo AI</option>
              <option value="GENERATION_FAILED">Tạo lỗi</option>
              <option value="CANCELLED">Đã hủy</option>
            </SelectField>
            <SelectField
              label="Sắp xếp"
              onChange={(value) => {
                setSort(value as typeof sort);
                setPage(1);
              }}
              value={sort}
            >
              <option value="newest">Mới nhất</option>
              <option value="oldest">Cũ nhất</option>
            </SelectField>
          </FilterBar>

          {loading && <LoadingState label="Đang tải danh sách lịch trình AI…" />}
          {error && <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />}
          {data && data.data.length === 0 && (
            <EmptyState
              description="Không có lịch trình nào khớp với bộ lọc hiện tại."
              icon="calendar"
              title="Không tìm thấy lịch trình"
            />
          )}
          {data && data.data.length > 0 && (
            <TableScroll>
              <table className="w-full min-w-[980px] text-left text-xs">
                <thead className="bg-[#eef2ff] text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Lịch trình</th>
                    <th className="px-4 py-3">Người tạo</th>
                    <th className="px-4 py-3">Quy mô</th>
                    <th className="px-4 py-3">Chi phí dự kiến</th>
                    <th className="px-4 py-3">Chỉnh sửa AI</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3">Ngày tạo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.data.map((trip) => {
                    const badge = tripStatusBadge[trip.status] ?? {
                      label: trip.status,
                      cls: 'bg-slate-100 text-slate-600',
                    };
                    return (
                      <tr className="hover:bg-slate-50/80" key={trip.id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{trip.title}</p>
                          <p className="text-[11px] text-slate-400">Trip #{trip.id}</p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={trip.user.fullName} size={34} />
                            <div>
                              <p className="font-semibold text-slate-800">
                                {maskSensitive ? maskName(trip.user.fullName) : trip.user.fullName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {maskSensitive ? maskEmail(trip.user.email) : trip.user.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {trip.daysCount} ngày · {trip.placesCount} địa điểm
                          {trip.numberOfPeople ? ` · ${trip.numberOfPeople} người` : ''}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">
                          {trip.estimatedCost ? formatVnd(trip.estimatedCost) : '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {trip.usedAIEditCount} lượt
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {formatDateTime(trip.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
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
              totalLabel={`Hiển thị ${data.data.length} trong ${data.meta.total} lịch trình`}
              totalPages={data.meta.totalPages}
            />
          )}
        </Panel>
      </Content>
    </>
  );
}
