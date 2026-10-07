import type { Workbook } from 'exceljs';
import type { PaginatedResponse } from '../types/admin.types';
import { adminLabel } from './admin-labels';

export type ExcelValue = string | number | boolean | null;
export interface ExcelColumn<T> {
  header: string;
  value: (row: T) => ExcelValue;
  width?: number;
  numFmt?: string;
}

export const MAX_EXPORT_ROWS = 10_000;
export const EXPORT_PAGE_SIZE = 100;

export async function collectExportRows<T>(
  getPage: (page: number, limit: number, signal: AbortSignal) => Promise<PaginatedResponse<T>>,
  signal: AbortSignal,
  onProgress: (count: number, total: number) => void,
): Promise<T[]> {
  const rows: T[] = [];
  let total = 0;
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page += 1) {
    signal.throwIfAborted();
    const response = await getPage(page, EXPORT_PAGE_SIZE, signal);
    signal.throwIfAborted();
    if (page === 1) {
      total = response.meta.total;
      totalPages = response.meta.totalPages;
      if (total > MAX_EXPORT_ROWS) {
        throw new Error('Có hơn 10.000 dòng. Vui lòng thu hẹp bộ lọc trước khi xuất Excel.');
      }
    } else if (response.meta.total !== total || response.meta.totalPages !== totalPages) {
      throw new Error('Dữ liệu đã thay đổi trong lúc xuất. Vui lòng thử lại để tránh thiếu dòng.');
    }
    rows.push(...response.data);
    if (rows.length > MAX_EXPORT_ROWS) throw new Error('Vượt giới hạn 10.000 dòng xuất Excel.');
    onProgress(rows.length, total);
  }
  if (rows.length !== total) throw new Error('Không tải đủ dữ liệu. Vui lòng thử xuất lại.');
  return rows;
}

export async function createExportWorkbook<T>(
  sheetName: string,
  columns: ExcelColumn<T>[],
  rows: T[],
  filters: Record<string, ExcelValue>,
): Promise<Workbook> {
  const { Workbook } = await import('exceljs');
  const workbook = new Workbook();
  workbook.creator = 'WeGo Admin';
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = columns.map((column, index) => ({
    header: column.header,
    key: `column${index}`,
    width: column.width ?? 24,
    style: column.numFmt ? { numFmt: column.numFmt } : undefined,
  }));
  for (const row of rows) {
    // Plain strings remain text, including values beginning with =, +, - or @.
    sheet.addRow(columns.map((column) => column.value(row)));
  }
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
  const info = workbook.addWorksheet('Thông tin xuất');
  info.columns = [
    { header: 'Thông tin', width: 30 },
    { header: 'Giá trị', width: 70 },
  ];
  info.addRow(['Phạm vi', 'Tất cả các trang theo bộ lọc tại thời điểm bấm xuất']);
  info.addRow([
    'Thời điểm (Việt Nam)',
    new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'short',
      timeStyle: 'medium',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(workbook.created),
  ]);
  info.addRow(['Số dòng', rows.length]);
  const enumFilters = new Set([
    'Trạng thái',
    'Vai trò',
    'Loại nội dung',
    'Lý do',
    'Sắp xếp',
    'Trạng thái hoạt động',
    'Cache',
    'Hành động',
    'Loại đối tượng',
  ]);
  for (const [key, value] of Object.entries(filters)) {
    info.addRow([
      key === 'Cache' ? 'Dữ liệu lưu trữ' : key,
      typeof value === 'string' && enumFilters.has(key) ? adminLabel(value) : (value ?? 'Tất cả'),
    ]);
  }
  return workbook;
}

export async function downloadExportWorkbook(
  workbook: Workbook,
  filename: string,
  signal?: AbortSignal,
): Promise<void> {
  const buffer = await workbook.xlsx.writeBuffer();
  signal?.throwIfAborted();
  const bytes = new Uint8Array(buffer.byteLength);
  bytes.set(new Uint8Array(buffer));
  const url = URL.createObjectURL(
    new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  link.download = `${filename}-${date}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
