'use client';

import { useState } from 'react';

import {
  ActionModal,
  AdminIcon,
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

import {
  changePlaceCuration,
  deleteAdminPlacePhoto,
  forceRefreshPlace,
  getAdminPlace,
} from '../api/admin-places.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { adminErrorMessage } from '../lib/api-error';
import { formatDateTime } from '../lib/format';
import { adminLabel } from '../lib/admin-labels';

type Modal = 'REFRESH' | 'CURATION' | 'DELETE_PHOTO' | null;

export function PlaceDetailScreen({ placeCacheId }: { placeCacheId: number }) {
  const toast = useToast();
  const [modal, setModal] = useState<Modal>(null);
  const [photoId, setPhotoId] = useState<number | null>(null);
  const {
    data: place,
    error,
    loading,
    refetch,
  } = useAdminQuery(`place:${placeCacheId}`, (signal) => getAdminPlace(placeCacheId, signal));

  const confirm = async (reason: string) => {
    if (!place || !modal) return;
    try {
      if (modal === 'CURATION') await changePlaceCuration(place.id, !place.isCurated, reason);
      if (modal === 'REFRESH') await forceRefreshPlace(place.googlePlaceId, reason);
      if (modal === 'DELETE_PHOTO' && photoId !== null)
        await deleteAdminPlacePhoto(place.googlePlaceId, photoId, reason);
      toast.success(modal === 'DELETE_PHOTO' ? 'Đã xóa ảnh địa điểm.' : 'Đã cập nhật địa điểm.');
      setModal(null);
      setPhotoId(null);
      refetch();
    } catch (mutationError) {
      toast.error(adminErrorMessage(mutationError));
      throw mutationError;
    }
  };

  return (
    <Content className="space-y-4">
      <BackLink href="/admin/places" label="Địa điểm / Chi tiết địa điểm" />
      {loading && <LoadingState label="Đang tải địa điểm…" />}
      {error && <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />}
      {place && (
        <>
          <div className="flex flex-wrap justify-end gap-2">
            <Button icon="star" onClick={() => setModal('CURATION')} variant="secondary">
              {place.isCurated ? 'Bỏ tuyển chọn' : 'Đánh dấu tuyển chọn'}
            </Button>
            <Button icon="refresh" onClick={() => setModal('REFRESH')}>
              Làm mới từ Google
            </Button>
          </div>
          <Panel className="overflow-hidden">
            <div className="relative min-h-64 bg-[#19243a] p-6 text-white">
              {place.photos[0] && (
                <div
                  className="absolute inset-0 bg-cover bg-center opacity-35"
                  style={{ backgroundImage: `url(${place.photos[0].url})` }}
                />
              )}
              <div className="relative max-w-3xl">
                <div className="flex flex-wrap gap-2">
                  <StatusBadge value={place.businessStatus ?? 'UNKNOWN'} />
                  <StatusBadge value={place.cacheStatus} />
                  {place.isCurated && <StatusBadge value="CURATED" />}
                </div>
                <h1 className="mt-4 text-3xl font-bold">{place.name}</h1>
                <p className="mt-2 text-sm text-white/80">
                  {place.formattedAddress ?? 'Chưa có địa chỉ'}
                </p>
              </div>
            </div>
          </Panel>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon="star"
              label="Điểm đánh giá"
              note="Đánh giá nội bộ"
              value={place.reviewSummary.average ?? '—'}
            />
            <StatCard
              icon="file"
              label="Tổng đánh giá"
              note="Review đang hoạt động"
              value={place.reviewSummary.count}
            />
            <StatCard
              icon="map-pin"
              label="Xuất hiện trong chuyến đi"
              note="Số chuyến đi có địa điểm này"
              value={place.stats.tripAppearanceCount}
            />
            <StatCard
              icon="users"
              label="Lượt yêu thích"
              note="Favorite liên quan"
              value={place.stats.favoriteCount}
            />
          </div>
          <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
            <Panel className="overflow-hidden">
              <PanelHeader title="Ảnh địa điểm" description={`${place.photos.length} ảnh`} />
              <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                {place.photos.length === 0 && (
                  <p className="text-xs text-slate-500">Chưa có ảnh.</p>
                )}
                {place.photos.map((photo) => (
                  <div
                    className="group relative aspect-video overflow-hidden rounded-lg bg-slate-100"
                    key={photo.id}
                  >
                    <div
                      className="absolute inset-0 bg-cover bg-center"
                      style={{ backgroundImage: `url(${photo.url})` }}
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-slate-950/65 p-2 text-[10px] text-white">
                      <span>
                        {adminLabel(photo.source)}
                        {photo.isPrimary ? ' · PRIMARY' : ''}
                      </span>
                      <button
                        aria-label="Xóa ảnh"
                        className="rounded p-1 hover:bg-white/20"
                        onClick={() => {
                          setPhotoId(photo.id);
                          setModal('DELETE_PHOTO');
                        }}
                        type="button"
                      >
                        <AdminIcon className="size-4" name="trash" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
            <div className="space-y-4">
              <Panel>
                <PanelHeader title="Thông tin vận hành" />
                <dl className="space-y-3 p-4 text-xs">
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Danh mục</dt>
                    <dd className="font-semibold">{place.category?.name ?? '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Điểm đánh giá Google</dt>
                    <dd className="font-semibold">{place.googleRating ?? '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Điện thoại</dt>
                    <dd className="font-semibold">{place.phoneNumber ?? '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Website</dt>
                    <dd className="max-w-48 truncate font-semibold">{place.website ?? '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Cập nhật</dt>
                    <dd className="font-semibold">{formatDateTime(place.lastUpdated)}</dd>
                  </div>
                </dl>
              </Panel>
              <Panel>
                <PanelHeader title="Thẻ địa điểm" />
                <div className="flex flex-wrap gap-2 p-4">
                  {place.placeTags.length === 0 && (
                    <span className="text-xs text-slate-500">Chưa có thẻ.</span>
                  )}
                  {place.placeTags.map(({ tag }) => (
                    <span
                      className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700"
                      key={tag.id}
                    >
                      {tag.name}
                    </span>
                  ))}
                </div>
              </Panel>
              <Panel>
                <PanelHeader title="Báo cáo đóng cửa đang chờ" />
                <div className="divide-y divide-slate-100">
                  {place.closureReports.length === 0 && (
                    <p className="p-4 text-xs text-slate-500">Không có báo cáo đang chờ.</p>
                  )}
                  {place.closureReports.map((report) => (
                    <div className="p-4 text-xs" key={report.id}>
                      <div className="flex justify-between">
                        <StatusBadge value={report.reason} />
                        <span className="text-slate-400">{formatDateTime(report.createdAt)}</span>
                      </div>
                      <p className="mt-2 text-slate-600">{report.comment ?? 'Không có ghi chú'}</p>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          </div>
          <ActionModal
            danger={modal === 'DELETE_PHOTO'}
            description={
              modal === 'REFRESH'
                ? 'Dữ liệu sẽ được lấy lại từ Google Places.'
                : modal === 'DELETE_PHOTO'
                  ? 'Ảnh sẽ bị xóa vĩnh viễn khỏi gallery.'
                  : 'Chỉ thay đổi cờ isCurated.'
            }
            onClose={() => {
              setModal(null);
              setPhotoId(null);
            }}
            onConfirm={confirm}
            open={Boolean(modal)}
            target={photoId ? `Photo #${photoId} · ${place.name}` : place.name}
            title={
              modal === 'REFRESH'
                ? 'Làm mới Google Places'
                : modal === 'DELETE_PHOTO'
                  ? 'Xóa ảnh địa điểm'
                  : 'Thay đổi tuyển chọn'
            }
          />
        </>
      )}
    </Content>
  );
}
