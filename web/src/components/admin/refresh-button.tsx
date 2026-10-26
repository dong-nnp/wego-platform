'use client';

import { Button } from './controls';

export function RefreshButton({
  fetching,
  onRefresh,
}: {
  fetching: boolean;
  onRefresh: () => void;
}) {
  return (
    <Button
      className="min-h-10"
      icon="refresh"
      variant="secondary"
      type="button"
      disabled={fetching}
      aria-busy={fetching}
      onClick={onRefresh}
    >
      {fetching ? 'Đang cập nhật…' : 'Làm mới'}
    </Button>
  );
}
