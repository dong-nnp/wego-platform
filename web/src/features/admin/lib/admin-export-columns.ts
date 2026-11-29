import type { AdminPayment, AdminTrip } from '../types/admin.types';
import type { ExcelColumn } from './excel-export';
import { formatDateTime, maskEmail, maskName } from './format';
import { adminLabel } from './admin-labels';

export function buildPaymentExportColumns(maskSensitive = false): ExcelColumn<AdminPayment>[] {
  return [
    { header: 'Mã giao dịch', value: (row) => row.transactionCode, width: 32 },
    {
      header: 'Người dùng',
      value: (row) => (maskSensitive ? maskName(row.user.fullName) : row.user.fullName),
      width: 30,
    },
    {
      header: 'Email',
      value: (row) => (maskSensitive ? maskEmail(row.user.email) : row.user.email),
      width: 36,
    },
    { header: 'Gói', value: (row) => row.tripPackage.name },
    { header: 'Số tiền (VND)', value: (row) => row.amount, numFmt: '#,##0' },
    { header: 'Trạng thái', value: (row) => adminLabel(row.status) },
    { header: 'Phương thức', value: (row) => row.paymentMethod },
    { header: 'Khởi tạo (VN)', value: (row) => formatDateTime(row.createdAt) },
    { header: 'Thanh toán (VN)', value: (row) => formatDateTime(row.paidAt) },
    { header: 'Hết hạn (VN)', value: (row) => formatDateTime(row.expiresAt) },
  ];
}

export function buildTripExportColumns(maskSensitive = false): ExcelColumn<AdminTrip>[] {
  return [
    { header: 'ID', value: (row) => row.id, width: 10 },
    { header: 'Tên lịch trình', value: (row) => row.title, width: 38 },
    {
      header: 'Người tạo',
      value: (row) => (maskSensitive ? maskName(row.user.fullName) : row.user.fullName),
      width: 26,
    },
    {
      header: 'Email',
      value: (row) => (maskSensitive ? maskEmail(row.user.email) : row.user.email),
      width: 34,
    },
    { header: 'Số ngày', value: (row) => row.daysCount },
    { header: 'Số địa điểm', value: (row) => row.placesCount },
    { header: 'Lượt sửa AI', value: (row) => row.usedAIEditCount },
    {
      header: 'Chi phí dự kiến (VND)',
      value: (row) => row.estimatedCost ?? 0,
      numFmt: '#,##0',
    },
    { header: 'Trạng thái', value: (row) => row.status },
    { header: 'Ngày tạo (VN)', value: (row) => formatDateTime(row.createdAt) },
  ];
}

export const paymentExportColumns: ExcelColumn<AdminPayment>[] = buildPaymentExportColumns(false);
