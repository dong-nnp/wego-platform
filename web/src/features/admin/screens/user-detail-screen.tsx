'use client';

import { useState } from 'react';

import {
  ActionModal,
  AdminIcon,
  Avatar,
  BackLink,
  Button,
  Content,
  RefreshButton,
  ErrorState,
  LoadingState,
  Panel,
  PanelHeader,
  StatCard,
  StatusBadge,
  TableScroll,
} from '@/components/admin';
import { useToast } from '@/components/ui/Toast';

import { adjustAdminUserCredit, changeAdminUserStatus, getAdminUser } from '../api/admin-users.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { adminErrorMessage } from '../lib/api-error';
import { formatDate, formatDateTime, formatVnd } from '../lib/format';
import { adminLabel } from '../lib/admin-labels';
import type { UserStatus } from '../types/admin.types';

type Modal = 'ban' | 'credit' | null;

export function UserDetailScreen({ userId }: { userId: number }) {
  const toast = useToast();
  const [modal, setModal] = useState<Modal>(null);
  const [credit, setCredit] = useState(1);
  const {
    data: user,
    error,
    loading,
    fetching,
    refetch,
  } = useAdminQuery(`user:${userId}`, (signal) => getAdminUser(userId, signal));

  const confirmStatus = async (reason: string) => {
    if (!user) throw new Error('Không tìm thấy người dùng.');
    const next: UserStatus = user.status === 'BANNED' ? 'ACTIVE' : 'BANNED';
    try {
      await changeAdminUserStatus(user.id, next, reason);
      toast.success(`Đã cập nhật tài khoản: ${adminLabel(next)}.`);
      setModal(null);
      refetch();
    } catch (mutationError) {
      toast.error(adminErrorMessage(mutationError));
      throw mutationError;
    }
  };

  const confirmCredit = async (reason: string) => {
    if (!user || !Number.isInteger(credit) || credit === 0) {
      const validationError = new Error('Số lượt tạo chuyến thay đổi phải là số nguyên khác 0.');
      toast.error(validationError.message);
      throw validationError;
    }
    try {
      await adjustAdminUserCredit(user.id, credit, reason);
      toast.success(`Đã điều chỉnh ${credit > 0 ? '+' : ''}${credit} lượt tạo chuyến.`);
      setModal(null);
      refetch();
    } catch (mutationError) {
      toast.error(adminErrorMessage(mutationError));
      throw mutationError;
    }
  };

  return (
    <Content className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/admin/users" label="Người dùng / Chi tiết tài khoản" />
        <RefreshButton fetching={fetching} onRefresh={refetch} />
      </div>
      {loading && <LoadingState variant="detail" label="Đang tải tài khoản…" />}
      {error && <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />}
      {user && (
        <>
          <Panel className="overflow-hidden">
            <div className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-start">
              <div className="flex gap-4">
                <Avatar name={user.fullName} size={72} src={user.avatarUrl ?? undefined} />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-bold text-slate-950">{user.fullName}</h1>
                    <StatusBadge value={user.role} />
                    <StatusBadge value={user.status} />
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{user.email}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    Tham gia {formatDate(user.createdAt)} ·{' '}
                    {user.isVerified ? 'Đã xác minh email' : 'Chưa xác minh email'}
                  </p>
                </div>
              </div>
              {user.role !== 'ADMIN' && user.status !== 'DELETED' && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    icon={user.status === 'BANNED' ? 'check' : 'shield'}
                    onClick={() => setModal('ban')}
                    variant={user.status === 'BANNED' ? 'primary' : 'danger'}
                  >
                    {user.status === 'BANNED' ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
                  </Button>
                  <Button icon="wallet" onClick={() => setModal('credit')} variant="secondary">
                    Điều chỉnh lượt tạo chuyến
                  </Button>
                </div>
              )}
            </div>
            {user.status === 'BANNED' && (
              <div className="mx-5 mb-5 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-800">
                <AdminIcon className="size-4 shrink-0" name="alert" />
                Tài khoản đang bị khóa và không thể đăng nhập.
              </div>
            )}
          </Panel>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              icon="map-pin"
              label="Chuyến đi"
              note="Tổng số chuyến"
              value={user.stats.tripsCount}
            />
            <StatCard
              icon="star"
              label="Đánh giá"
              note="Tổng đánh giá"
              value={user.stats.reviewsCount}
            />
            <StatCard
              icon="file"
              label="Bài cộng đồng"
              note="Tổng bài viết"
              value={user.stats.postsCount}
            />
            <StatCard
              icon="card"
              label="Thanh toán"
              note="Tổng giao dịch"
              value={user.stats.paymentsCount}
            />
            <StatCard
              icon="wallet"
              label="Lượt tạo chuyến còn lại"
              note="Lượt tạo chuyến"
              value={user.remainingTrips}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Panel className="overflow-hidden">
              <PanelHeader title="Biến động lượt tạo chuyến gần đây" />
              <TableScroll>
                <table className="w-full min-w-[650px] text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Thời gian</th>
                      <th className="px-4 py-3">Loại</th>
                      <th className="px-4 py-3">Trước</th>
                      <th className="px-4 py-3">Thay đổi</th>
                      <th className="px-4 py-3">Sau</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {user.recentQuotaLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-3 text-slate-500">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={log.action} />
                        </td>
                        <td className="px-4 py-3">{log.beforeTrips}</td>
                        <td
                          className={`px-4 py-3 font-bold ${log.changeTrips > 0 ? 'text-emerald-700' : 'text-rose-700'}`}
                        >
                          {log.changeTrips > 0 ? '+' : ''}
                          {log.changeTrips}
                        </td>
                        <td className="px-4 py-3 font-semibold">{log.afterTrips}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            </Panel>
            <Panel className="overflow-hidden">
              <PanelHeader title="Thanh toán gần đây" />
              <div className="divide-y divide-slate-100">
                {user.recentPayments.length === 0 && (
                  <p className="p-5 text-xs text-slate-500">Chưa có giao dịch.</p>
                )}
                {user.recentPayments.map((payment) => (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 p-4"
                    key={payment.id}
                  >
                    <div>
                      <p className="text-xs font-semibold">{payment.tripPackage.name}</p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {payment.transactionCode}
                      </p>
                    </div>
                    <strong className="text-sm">{formatVnd(payment.amount)}</strong>
                    <StatusBadge value={payment.status} />
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          <ActionModal
            danger={user.status !== 'BANNED'}
            description="Các phiên đăng nhập sẽ được thu hồi khi khóa tài khoản."
            onClose={() => setModal(null)}
            onConfirm={confirmStatus}
            open={modal === 'ban'}
            target={`${user.fullName} · ${user.email}`}
            title={user.status === 'BANNED' ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
          />
          <ActionModal
            description="Số thay đổi phải là số nguyên khác 0 và số dư sau điều chỉnh không được âm."
            onClose={() => setModal(null)}
            onConfirm={confirmCredit}
            open={modal === 'credit'}
            target={`${user.fullName} · Lượt tạo chuyến hiện tại: ${user.remainingTrips}`}
            title="Điều chỉnh lượt tạo chuyến"
          >
            <label className="text-xs font-semibold text-slate-700">
              Số lượt tạo chuyến thay đổi
              <input
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                onChange={(event) => setCredit(Number(event.target.value))}
                type="number"
                value={credit}
              />
            </label>
          </ActionModal>
        </>
      )}
    </Content>
  );
}
