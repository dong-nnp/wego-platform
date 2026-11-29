'use client';

import { useState } from 'react';

import {
  ActionModal,
  AdminIcon,
  Content,
  RefreshButton,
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
import { useToast } from '@/components/ui/Toast';

import { changePlaceCuration, forceRefreshPlace, listAdminPlaces } from '../api/admin-places.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { adminErrorMessage } from '../lib/api-error';
import { relativeTime } from '../lib/format';
import type { AdminPlace, BusinessStatus, CacheStatus } from '../types/admin.types';

type PlaceAction = { place: AdminPlace; type: 'REFRESH' | 'CURATION' } | null;

export function PlacesScreen() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const deferredSearch = useDebouncedValue(search.trim());
  const [businessStatus, setBusinessStatus] = useState<BusinessStatus | ''>('');
  const [cacheStatus, setCacheStatus] = useState<CacheStatus | ''>('');
  const [curated, setCurated] = useState('');
  const [sort, setSort] = useState<'updated_desc' | 'updated_asc' | 'newest' | 'name'>(
    'updated_desc',
  );
  const [action, setAction] = useState<PlaceAction>(null);
  const requestKey = `places:${page}:${pageSize}:${deferredSearch}:${businessStatus}:${cacheStatus}:${curated}:${sort}`;
  const { data, error, loading, fetching, refetch } = useAdminQuery(requestKey, (signal) =>
    listAdminPlaces(
      {
        page,
        limit: pageSize,
        search: deferredSearch || undefined,
        businessStatus: businessStatus || undefined,
        cacheStatus: cacheStatus || undefined,
        isCurated: curated === '' ? undefined : curated === 'true',
        sort,
      },
      signal,
    ),
  );

  const confirm = async (reason: string) => {
    if (!action) return;
    try {
      if (action.type === 'CURATION') {
        await changePlaceCuration(action.place.id, !action.place.isCurated, reason);
        toast.success('Đã cập nhật trạng thái tuyển chọn.');
      } else {
        await forceRefreshPlace(action.place.googlePlaceId, reason);
        toast.success('Đã làm mới dữ liệu địa điểm từ Google Places.');
      }
      setAction(null);
      refetch();
    } catch (mutationError) {
      toast.error(adminErrorMessage(mutationError));
      throw mutationError;
    }
  };

  return (
    <>
      <PageHeader
        actions={<RefreshButton fetching={fetching} onRefresh={refetch} />}
        description="Tra cứu và quản lý các địa điểm trên nền tảng WeGo."
        icon="map-pin"
        title="Quản lý địa điểm"
      />
      <Content>
        <Panel className="overflow-hidden">
          <FilterBar className="xl:flex-row">
            <SearchField
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder="Tìm theo tên địa điểm hoặc địa chỉ…"
              value={search}
            />
            <SelectField
              label="Trạng thái hoạt động"
              onChange={(value) => {
                setBusinessStatus(value as BusinessStatus | '');
                setPage(1);
              }}
              value={businessStatus}
            >
              <option value="">Tất cả hoạt động</option>
              <option>OPERATIONAL</option>
              <option>CLOSED_TEMPORARILY</option>
              <option>CLOSED_PERMANENTLY</option>
            </SelectField>
            <SelectField
              label="Dữ liệu lưu trữ"
              onChange={(value) => {
                setCacheStatus(value as CacheStatus | '');
                setPage(1);
              }}
              value={cacheStatus}
            >
              <option value="">Tất cả dữ liệu lưu trữ</option>
              <option>VALID</option>
              <option>EXPIRED</option>
            </SelectField>
            <SelectField
              label="Tuyển chọn"
              onChange={(value) => {
                setCurated(value);
                setPage(1);
              }}
              value={curated}
            >
              <option value="">Tất cả tuyển chọn</option>
              <option value="true">Đã tuyển chọn</option>
              <option value="false">Chưa tuyển chọn</option>
            </SelectField>
            <SelectField
              label="Sắp xếp"
              onChange={(value) => {
                setSort(value as typeof sort);
                setPage(1);
              }}
              value={sort}
            >
              <option value="updated_desc">Cập nhật mới nhất</option>
              <option value="updated_asc">Cập nhật cũ nhất</option>
              <option value="newest">Mới tạo</option>
              <option value="name">Tên A–Z</option>
            </SelectField>
          </FilterBar>
          {loading && <LoadingState label="Đang tải địa điểm…" />}
          {error && <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />}
          {data && data.data.length === 0 && (
            <EmptyState
              description="Không có địa điểm phù hợp với bộ lọc hiện tại."
              icon="map-pin"
              title="Không tìm thấy địa điểm"
            />
          )}
          {data && data.data.length > 0 && (
            <TableScroll>
              <table className="w-full min-w-[1060px] text-left text-xs">
                <thead className="bg-[#eef2ff] text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Địa điểm</th>
                    <th className="px-4 py-3">Địa chỉ</th>
                    <th className="px-4 py-3">Hoạt động</th>
                    <th className="px-4 py-3">Dữ liệu lưu trữ</th>
                    <th className="px-4 py-3">Tuyển chọn</th>
                    <th className="px-4 py-3">Ảnh</th>
                    <th className="px-4 py-3">Cập nhật</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.data.map((place) => (
                    <tr className="hover:bg-slate-50" key={place.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-700">
                            <AdminIcon className="size-5" name="map-pin" />
                          </span>
                          <div>
                            <p className="font-semibold text-slate-900">{place.name}</p>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-xs px-4 py-3 text-slate-600">
                        {place.formattedAddress ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={place.businessStatus ?? 'UNKNOWN'} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={place.cacheStatus} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={place.isCurated ? 'CURATED' : 'NOT_CURATED'} />
                      </td>
                      <td className="px-4 py-3 font-semibold">{place.photoCount}</td>
                      <td className="px-4 py-3 text-slate-500">
                        {relativeTime(place.lastUpdated)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <button
                            aria-label="Làm mới Google"
                            className="rounded-lg p-2 text-sky-700 hover:bg-sky-50"
                            onClick={() => setAction({ place, type: 'REFRESH' })}
                            type="button"
                          >
                            <AdminIcon className="size-4" name="refresh" />
                          </button>
                          <button
                            aria-label="Đổi tuyển chọn"
                            className={`rounded-lg p-2 hover:bg-amber-50 ${place.isCurated ? 'text-amber-600' : 'text-slate-400'}`}
                            onClick={() => setAction({ place, type: 'CURATION' })}
                            type="button"
                          >
                            <AdminIcon className="size-4" name="star" />
                          </button>
                          <TextLink href={`/admin/places/${place.id}`} icon="eye">
                            <span className="sr-only">Xem chi tiết {place.name}</span>
                          </TextLink>
                        </div>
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
              totalLabel={`Hiển thị ${data.data.length} trong ${data.meta.total} địa điểm`}
              totalPages={data.meta.totalPages}
            />
          )}
        </Panel>
      </Content>
      <ActionModal
        description={
          action?.type === 'REFRESH'
            ? 'Hệ thống sẽ cập nhật dữ liệu từ Google Places và ghi nhật ký quản trị.'
            : 'Chỉ thay đổi trạng thái tuyển chọn của địa điểm.'
        }
        onClose={() => setAction(null)}
        onConfirm={confirm}
        open={Boolean(action)}
        target={action?.place.name}
        title={
          action?.type === 'REFRESH' ? 'Làm mới Google Places' : 'Thay đổi trạng thái tuyển chọn'
        }
      />
    </>
  );
}
