'use client';

import { useState } from 'react';

import {
  ActionModal,
  Avatar,
  BackLink,
  Button,
  Content,
  RefreshButton,
  ErrorState,
  LoadingState,
  Panel,
  PanelHeader,
  StatusBadge,
  TableScroll,
} from '@/components/admin';
import { useToast } from '@/components/ui/Toast';

import { getAdminPayment, syncAdminPayment } from '../api/admin-payments.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { adminErrorMessage } from '../lib/api-error';
import { formatDateTime, formatVnd } from '../lib/format';
import { adminLabel } from '../lib/admin-labels';

export function PaymentDetailScreen({ paymentId }: { paymentId: number }) {
  const toast = useToast();
  const [modal, setModal] = useState(false);
  const {
    data: payment,
    error,
    loading,
    fetching,
    refetch,
  } = useAdminQuery(`payment:${paymentId}`, (signal) => getAdminPayment(paymentId, signal));

  const sync = async (reason: string) => {
    try {
      await syncAdminPayment(paymentId, reason);
      toast.success('Đã đối soát giao dịch với payOS.');
      setModal(false);
      refetch();
    } catch (mutationError) {
      toast.error(adminErrorMessage(mutationError));
      throw mutationError;
    }
  };

  if (loading)
    return (
      <Content>
        <LoadingState variant="detail" label="Đang tải giao dịch…" />
      </Content>
    );
  if (error)
    return (
      <Content>
        <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />
      </Content>
    );
  if (!payment) return null;

  return (
    <Content className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/admin/payments" label="Quản lý thanh toán / Chi tiết giao dịch" />
        <RefreshButton fetching={fetching} onRefresh={refetch} />
      </div>
      <Panel>
        <div className="flex flex-col justify-between gap-3 p-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold">Chi tiết giao dịch</h1>
              <StatusBadge value={payment.status} />
            </div>
            <p className="mt-1 font-mono text-xs text-slate-500">{payment.transactionCode}</p>
          </div>
          <Button icon="refresh" onClick={() => setModal(true)}>
            Đối soát với payOS
          </Button>
        </div>
        <div className="grid gap-3 border-t border-slate-100 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-slate-500">Số tiền</p>
            <strong className="mt-1 block text-lg">{formatVnd(payment.amount)}</strong>
          </div>
          <div>
            <p className="text-slate-500">Phương thức</p>
            <strong className="mt-1 block">{payment.paymentMethod ?? '—'}</strong>
          </div>
          <div>
            <p className="text-slate-500">Khởi tạo</p>
            <strong className="mt-1 block">{formatDateTime(payment.createdAt)}</strong>
          </div>
          <div>
            <p className="text-slate-500">Thanh toán</p>
            <strong className="mt-1 block">
              {payment.paidAt ? formatDateTime(payment.paidAt) : '—'}
            </strong>
          </div>
        </div>
      </Panel>
      <div className="grid gap-4 xl:grid-cols-[1fr_390px]">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Panel>
              <PanelHeader title="Người dùng" />
              <div className="flex items-center gap-3 p-4">
                <Avatar name={payment.user.fullName} size={44} />
                <div>
                  <p className="text-sm font-semibold">{payment.user.fullName}</p>
                  <p className="text-xs text-slate-500">{payment.user.email}</p>
                  {payment.user.status && (
                    <div className="mt-2">
                      <StatusBadge value={payment.user.status} />
                    </div>
                  )}
                </div>
              </div>
            </Panel>
            <Panel>
              <PanelHeader title="Gói dịch vụ" />
              <div className="p-4 text-xs">
                <p className="text-sm font-semibold">{payment.tripPackage.name}</p>
                <p className="mt-1 text-slate-500">
                  {payment.tripPackage.description ??
                    `${payment.tripPackage.tripCount} lượt tạo chuyến`}
                </p>
                {payment.tripPackage.price !== undefined && (
                  <p className="mt-3 font-bold">{formatVnd(payment.tripPackage.price)}</p>
                )}
              </div>
            </Panel>
          </div>
          <Panel className="overflow-hidden">
            <PanelHeader title="Lịch sử lượt tạo chuyến liên quan" />
            <TableScroll>
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Thời gian</th>
                    <th className="px-4 py-3">Hành động</th>
                    <th className="px-4 py-3">Trước</th>
                    <th className="px-4 py-3">Thay đổi</th>
                    <th className="px-4 py-3">Sau</th>
                    <th className="px-4 py-3">Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payment.tripQuotaLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 text-slate-500">{formatDateTime(log.createdAt)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={log.action} />
                      </td>
                      <td className="px-4 py-3">{log.beforeTrips}</td>
                      <td className="px-4 py-3 font-bold">
                        {log.changeTrips > 0 ? '+' : ''}
                        {log.changeTrips}
                      </td>
                      <td className="px-4 py-3">{log.afterTrips}</td>
                      <td className="px-4 py-3 text-slate-500">{log.description ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
            {payment.tripQuotaLogs.length === 0 && (
              <p className="p-4 text-xs text-slate-500">
                Chưa có lịch sử lượt tạo chuyến liên quan.
              </p>
            )}
          </Panel>
          <Panel>
            <PanelHeader title="Lịch sử đối soát quản trị" />
            <div className="space-y-3 p-4">
              {payment.auditLogs.length === 0 && (
                <p className="text-xs text-slate-500">Chưa có lần đối soát thủ công.</p>
              )}
              {payment.auditLogs.map((log) => (
                <div className="border-l-2 border-sky-300 pl-3 text-xs" key={log.id}>
                  <p className="font-semibold">{adminLabel(log.action)}</p>
                  <p className="mt-1 text-slate-500">{log.reason}</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {log.admin.fullName} · {formatDateTime(log.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Thông tin thanh toán" />
            <div className="p-4 text-xs">
              <dl className="space-y-3">
                <div>
                  <dt className="text-slate-500">Đường dẫn thanh toán</dt>
                  <dd className="mt-1 break-all">{payment.checkoutUrl ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Hết hạn</dt>
                  <dd className="mt-1 font-semibold">
                    {payment.expiresAt ? formatDateTime(payment.expiresAt) : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Ghi chú</dt>
                  <dd className="mt-1">{payment.note ?? '—'}</dd>
                </div>
              </dl>
            </div>
          </Panel>
        </div>
      </div>
      <ActionModal
        description="Kiểm tra và cập nhật trạng thái thanh toán thực tế từ payOS."
        onClose={() => setModal(false)}
        onConfirm={sync}
        open={modal}
        target={`${payment.transactionCode} · ${formatVnd(payment.amount)}`}
        title="Đối soát giao dịch"
      />
    </Content>
  );
}
