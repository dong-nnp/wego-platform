'use client';

import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/ui/Toast';
import { adminErrorMessage } from '@/features/admin/lib/api-error';
import {
  collectExportRows,
  createExportWorkbook,
  downloadExportWorkbook,
  type ExcelColumn,
  type ExcelValue,
} from '@/features/admin/lib/excel-export';
import type { PaginatedResponse } from '@/features/admin/types/admin.types';
import { Button } from './controls';

export function ExcelExportButton<T>({
  getPage,
  columns,
  filename,
  sheetName,
  filters,
  disabled = false,
}: {
  getPage: (page: number, limit: number, signal: AbortSignal) => Promise<PaginatedResponse<T>>;
  columns: ExcelColumn<T>[];
  filename: string;
  sheetName: string;
  filters: Record<string, ExcelValue>;
  disabled?: boolean;
}) {
  const toast = useToast();
  const request = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  useEffect(
    () => () => {
      request.current?.abort();
    },
    [],
  );

  const exportData = async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setProgress('Đang tải…');
    try {
      const rows = await collectExportRows(getPage, controller.signal, (count, total) => {
        if (!controller.signal.aborted) setProgress(`${count}/${total}`);
      });
      if (!rows.length) {
        toast.info('Không có dữ liệu phù hợp để xuất.');
        return;
      }
      setProgress('Đang tạo file…');
      const workbook = await createExportWorkbook(sheetName, columns, rows, filters);
      controller.signal.throwIfAborted();
      await downloadExportWorkbook(workbook, filename, controller.signal);
      toast.success(`Đã xuất ${rows.length} dòng dữ liệu.`);
    } catch (error: unknown) {
      if (!controller.signal.aborted) toast.error(adminErrorMessage(error));
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (!controller.signal.aborted) setProgress(null);
      }
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Button
        icon="download"
        variant="secondary"
        disabled={disabled || progress !== null}
        title="Xuất tất cả các trang theo bộ lọc hiện tại (tối đa 10.000 dòng)"
        onClick={() => void exportData()}
      >
        {progress ?? 'Xuất Excel'}
      </Button>
      {progress !== null && (
        <Button
          variant="ghost"
          onClick={() => {
            request.current?.abort();
            request.current = null;
            setProgress(null);
          }}
        >
          Hủy
        </Button>
      )}
    </div>
  );
}
