'use client';

import { useState } from 'react';

import {
  Avatar,
  Content,
  RefreshButton,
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
  StatusBadge,
  TableScroll,
  TextLink,
} from '@/components/admin';

import { listAdminPayments } from '../api/admin-payments.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { adminErrorMessage } from '../lib/api-error';
import { buildPaymentExportColumns } from '../lib/admin-export-columns';
import { formatDateTime, formatVnd, maskEmail, maskName } from '../lib/format';
import type { PaymentStatus } from '../types/admin.types';

export function PaymentsScreen() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const deferredSearch = useDebouncedValue(search.trim());
  const [status, setStatus] = useState<PaymentStatus | ''>('');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [maskSensitive, setMaskSensitive] = useState(false);
  const requestKey = `payments:${page}:${pageSize}:${deferredSearch}:${status}:${sort}`;
  const { data, error, loading, fetching, refetch } = useAdminQuery(requestKey, (signal) =>
    listAdminPayments(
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
              columns={buildPaymentExportColumns(maskSensitive)}
              filename={maskSensitive ? 'wego-thanh-toan-bao-cao' : 'wego-thanh-toan'}

              sheetName="Thanh toán"
              disabled={loading || !data?.meta.total || search.trim() !== deferredSearch}
              filters={{
                'Tìm kiếm': deferredSearch || null,
                'Trạng thái': status || null,
                'Sắp xếp': sort,
                'Ẩn PII': maskSensitive ? 'Có' : null,
              }}
              getPage={(exportPage, limit, signal) =>
                listAdminPayments(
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
        description="Danh sách giao dịch và trạng thái do payOS cung cấp."
        icon="card"
        title="Quản lý thanh toán"
      />
      <Content>
        <Panel className="overflow-hidden">
          <FilterBar>
            <SearchField
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder="Tìm mã giao dịch, tên người dùng hoặc email…"
              value={search}
            />
            <SelectField
              label="Trạng thái"
              onChange={(value) => {
                setStatus(value as PaymentStatus | '');
                setPage(1);
              }}
              value={status}
            >
              <option value="">Tất cả trạng thái</option>
              <option>PENDING</option>
              <option>SUCCESS</option>
              <option>FAILED</option>
              <option>CANCELLED</option>
              <option>EXPIRED</option>
              <option>REFUNDED</option>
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
          {loading && <LoadingState label="Đang tải giao dịch…" />}
          {error && <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />}
          {data && data.data.length === 0 && (
            <EmptyState
              description="Không có giao dịch phù hợp với bộ lọc hiện tại."
              icon="card"
              title="Không tìm thấy giao dịch"
            />
          )}
          {data && data.data.length > 0 && (
            <TableScroll>
              <table className="w-full min-w-[1080px] text-left text-xs">
                <thead className="bg-[#eef2ff] text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Giao dịch</th>
                    <th className="px-4 py-3">Người dùng</th>
                    <th className="px-4 py-3">Gói</th>
                    <th className="px-4 py-3">Số tiền</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3">Khởi tạo</th>
                    <th className="px-4 py-3">Thanh toán</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.data.map((payment) => (
                    <tr className="hover:bg-slate-50" key={payment.id}>
                      <td className="px-4 py-3">
                        <p className="font-mono font-semibold text-sky-700">
                          {payment.transactionCode}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Avatar name={payment.user.fullName} size={34} />
                          <div>
                            <p className="font-semibold">
                              {maskSensitive
                                ? maskName(payment.user.fullName)
                                : payment.user.fullName}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {maskSensitive ? maskEmail(payment.user.email) : payment.user.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">{payment.tripPackage.name}</td>
                      <td className="px-4 py-3 font-bold">{formatVnd(payment.amount)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={payment.status} />
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {formatDateTime(payment.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {payment.paidAt ? formatDateTime(payment.paidAt) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <TextLink href={`/admin/payments/${payment.id}`}>Chi tiết</TextLink>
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
              totalLabel={`Hiển thị ${data.data.length} trong ${data.meta.total} giao dịch`}
              totalPages={data.meta.totalPages}
            />
          )}
        </Panel>
      </Content>
    </>
  );
}
