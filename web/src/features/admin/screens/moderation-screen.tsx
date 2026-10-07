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
  SelectField,
  StatusBadge,
  TableScroll,
  TextLink,
} from '@/components/admin';

import { listContentReports } from '../api/admin-moderation.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { adminErrorMessage } from '../lib/api-error';
import { formatDateTime } from '../lib/format';
import type { ContentReportReason, ContentTargetType, ReportStatus } from '../types/admin.types';

export function ModerationScreen() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [status, setStatus] = useState<ReportStatus>('PENDING');
  const [type, setType] = useState<ContentTargetType | ''>('');
  const [reason, setReason] = useState<ContentReportReason | ''>('');
  const [sort, setSort] = useState<'most_reported' | 'newest' | 'oldest'>('most_reported');
  const requestKey = `moderation:${page}:${pageSize}:${status}:${type}:${reason}:${sort}`;
  const { data, error, loading, refetch } = useAdminQuery(requestKey, (signal) =>
    listContentReports(
      {
        page,
        limit: pageSize,
        status,
        targetType: type || undefined,
        reason: reason || undefined,
        sort,
      },
      signal,
    ),
  );

  return (
    <>
      <PageHeader
        description="Hàng đợi báo cáo nội dung được nhóm theo đối tượng bị báo cáo."
        icon="shield"
        title="Kiểm duyệt nội dung"
      />
      <Content>
        <Panel className="overflow-hidden">
          <FilterBar>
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
              label="Loại đối tượng"
              onChange={(value) => {
                setType(value as ContentTargetType | '');
                setPage(1);
              }}
              value={type}
            >
              <option value="">Tất cả đối tượng</option>
              <option>POST</option>
              <option>COMMENT</option>
              <option>REVIEW</option>
              <option>PLACE_PHOTO</option>
            </SelectField>
            <SelectField
              label="Lý do"
              onChange={(value) => {
                setReason(value as ContentReportReason | '');
                setPage(1);
              }}
              value={reason}
            >
              <option value="">Tất cả lý do</option>
              <option>SPAM</option>
              <option>HARASSMENT</option>
              <option>INAPPROPRIATE</option>
              <option>MISINFORMATION</option>
              <option>COPYRIGHT</option>
              <option>OTHER</option>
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
          {loading && <LoadingState label="Đang tải hàng đợi kiểm duyệt…" />}
          {error && <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />}
          {data && data.data.length === 0 && (
            <EmptyState
              description="Không có báo cáo phù hợp với bộ lọc hiện tại."
              icon="shield"
              title="Hàng đợi trống"
            />
          )}
          {data && data.data.length > 0 && (
            <TableScroll>
              <table className="w-full min-w-[980px] text-left text-xs">
                <thead className="bg-[#f0f3ff] text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Nội dung</th>
                    <th className="px-4 py-3">Loại</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3">Số báo cáo</th>
                    <th className="px-4 py-3">Lý do</th>
                    <th className="px-4 py-3">Gần nhất</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.data.map((group) => (
                    <tr className="hover:bg-slate-50" key={`${group.targetType}:${group.targetId}`}>
                      <td className="max-w-sm px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {group.target?.title ?? 'Nội dung bị báo cáo'}
                        </p>
                        <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">
                          {group.target?.content ?? 'Không có nội dung văn bản'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={group.targetType} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={group.target?.status ?? 'UNKNOWN'} />
                      </td>
                      <td className="px-4 py-3 text-lg font-bold">{group.reportCount}</td>
                      <td className="px-4 py-3">
                        <div className="flex max-w-48 flex-wrap gap-1">
                          {group.reasons.map((item) => (
                            <StatusBadge key={item} value={item} />
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {formatDateTime(group.latestReportedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {group.latestReport && (
                          <TextLink href={`/admin/moderation/${group.latestReport.id}`}>
                            Thẩm định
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
              totalLabel={`Hiển thị ${data.data.length} trong ${data.meta.total} nhóm báo cáo`}
              totalPages={data.meta.totalPages}
            />
          )}
        </Panel>
      </Content>
    </>
  );
}
