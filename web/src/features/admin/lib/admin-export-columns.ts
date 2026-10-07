import type { AdminPayment } from '../types/admin.types';
import type { ExcelColumn } from './excel-export';
import { formatDateTime } from './format';
import { adminLabel } from './admin-labels';

export const paymentExportColumns: ExcelColumn<AdminPayment>[] = [
  { header: 'Mã giao dịch', value: (row) => row.transactionCode, width: 32 },
  { header: 'Người dùng', value: (row) => row.user.fullName, width: 30 },
  { header: 'Email', value: (row) => row.user.email, width: 36 },
  { header: 'Gói', value: (row) => row.tripPackage.name },
  { header: 'Số tiền (VND)', value: (row) => row.amount, numFmt: '#,##0' },
  { header: 'Trạng thái', value: (row) => adminLabel(row.status) },
  { header: 'Phương thức', value: (row) => row.paymentMethod },
  { header: 'Khởi tạo (VN)', value: (row) => formatDateTime(row.createdAt) },
  { header: 'Thanh toán (VN)', value: (row) => formatDateTime(row.paidAt) },
  { header: 'Hết hạn (VN)', value: (row) => formatDateTime(row.expiresAt) },
];
