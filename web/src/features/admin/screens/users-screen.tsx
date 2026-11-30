'use client';

import { useState } from 'react';

import {
  ActionModal,
  AdminIcon,
  Avatar,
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

import { changeAdminUserStatus, listAdminUsers } from '../api/admin-users.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { adminErrorMessage } from '../lib/api-error';
import { adminLabel } from '../lib/admin-labels';
import { formatDate, maskEmail, maskName } from '../lib/format';
import type { AdminUser, Role, UserStatus } from '../types/admin.types';

export function UsersScreen() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const deferredSearch = useDebouncedValue(search.trim());
  const [status, setStatus] = useState<UserStatus | ''>('');
  const [role, setRole] = useState<Role | ''>('');
  const [sort, setSort] = useState<'newest' | 'oldest' | 'name_asc' | 'name_desc'>('newest');
  const [maskSensitive, setMaskSensitive] = useState(false);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const requestKey = `users:${page}:${pageSize}:${deferredSearch}:${status}:${role}:${sort}`;
  const { data, error, loading, fetching, refetch } = useAdminQuery(requestKey, (signal) =>
    listAdminUsers(
      {
        page,
        limit: pageSize,
        search: deferredSearch || undefined,
        status: status || undefined,
        role: role || undefined,
        sort,
      },
      signal,
    ),
  );

  const changeStatus = async (reason: string) => {
    if (!selectedUser) return;
    const nextStatus: UserStatus = selectedUser.status === 'BANNED' ? 'ACTIVE' : 'BANNED';
    try {
      await changeAdminUserStatus(selectedUser.id, nextStatus, reason);
      toast.success(`Đã cập nhật ${selectedUser.fullName}: ${adminLabel(nextStatus)}.`);
      setSelectedUser(null);
      refetch();
    } catch (mutationError) {
      toast.error(adminErrorMessage(mutationError));
      throw mutationError;
    }
  };

  return (
    <>
      <PageHeader
        actions={
          <button
            type="button"
            onClick={() => setMaskSensitive((prev) => !prev)}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              maskSensitive
                ? 'border-sky-600 bg-sky-50 text-sky-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {maskSensitive ? 'Đang ẩn thông tin nhạy cảm' : 'Ẩn thông tin (Chụp báo cáo)'}
          </button>
        }

        description="Tìm kiếm, kiểm tra trạng thái và quản lý quyền truy cập của người dùng WeGo."
        icon="users"
        title="Quản lý người dùng"
      />
      <Content>
        <Panel className="overflow-hidden">
          <FilterBar>
            <SearchField
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder="Tìm theo tên người dùng hoặc email…"
              value={search}
            />
            <SelectField
              label="Trạng thái"
              onChange={(value) => {
                setStatus(value as UserStatus | '');
                setPage(1);
              }}
              value={status}
            >
              <option value="">Tất cả trạng thái</option>
              <option>ACTIVE</option>
              <option>BANNED</option>
              <option>DELETED</option>
            </SelectField>
            <SelectField
              label="Vai trò"
              onChange={(value) => {
                setRole(value as Role | '');
                setPage(1);
              }}
              value={role}
            >
              <option value="">Tất cả vai trò</option>
              <option>ADMIN</option>
              <option>MODERATOR</option>
              <option>USER</option>
            </SelectField>
            <SelectField
              label="Sắp xếp"
              onChange={(value) => {
                setSort(value as typeof sort);
                setPage(1);
              }}
              value={sort}
            >
              <option value="newest">Mới nhất</option>
              <option value="oldest">Cũ nhất</option>
              <option value="name_asc">Tên A–Z</option>
              <option value="name_desc">Tên Z–A</option>
            </SelectField>
          </FilterBar>
          {loading && <LoadingState label="Đang tải người dùng…" />}
          {error && <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />}
          {data && data.data.length === 0 && (
            <EmptyState
              description="Không có người dùng phù hợp với điều kiện tìm kiếm hiện tại."
              title="Không tìm thấy người dùng"
            />
          )}
          {data && data.data.length > 0 && (
            <TableScroll>
              <table className="w-full min-w-[980px] text-left text-xs">
                <thead className="bg-[#f0f3ff] text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Người dùng</th>
                    <th className="px-4 py-3">Vai trò</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3">Lượt tạo chuyến</th>
                    <th className="px-4 py-3">Hoạt động</th>
                    <th className="px-4 py-3">Ngày tham gia</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.data.map((user) => (
                    <tr className="hover:bg-slate-50/80" key={user.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar
                            name={user.fullName}
                            size={38}
                            src={user.avatarUrl ?? undefined}
                          />
                          <div>
                            <p className="font-semibold text-slate-900">
                              {maskSensitive ? maskName(user.fullName) : user.fullName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {maskSensitive ? maskEmail(user.email) : user.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={user.role} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={user.status} />
                      </td>
                      <td className="px-4 py-3 font-semibold">{user.remainingTrips}</td>
                      <td className="px-4 py-3 text-slate-500">
                        {user.stats.tripsCount} chuyến · {user.stats.reviewsCount} đánh giá ·{' '}
                        {user.stats.postsCount} bài
                      </td>
                      <td className="px-4 py-3 text-slate-500">{formatDate(user.createdAt)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <TextLink href={`/admin/users/${user.id}`}>Chi tiết</TextLink>
                          {user.role !== 'ADMIN' && user.status !== 'DELETED' && (
                            <button
                              aria-label={user.status === 'BANNED' ? 'Mở khóa' : 'Khóa'}
                              className={`rounded-lg p-2 ${user.status === 'BANNED' ? 'text-emerald-600 hover:bg-emerald-50' : 'text-rose-600 hover:bg-rose-50'}`}
                              onClick={() => setSelectedUser(user)}
                              type="button"
                            >
                              <AdminIcon
                                className="size-4"
                                name={user.status === 'BANNED' ? 'unlock' : 'lock'}
                              />
                            </button>
                          )}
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
              totalLabel={`Hiển thị ${data.data.length} trong ${data.meta.total} người dùng`}
              totalPages={data.meta.totalPages}
            />
          )}
        </Panel>
      </Content>
      <ActionModal
        danger={selectedUser?.status !== 'BANNED'}
        description="Thao tác sẽ thay đổi khả năng đăng nhập của tài khoản và được ghi nhật ký quản trị."
        confirmLabel={
          selectedUser?.status === 'BANNED' ? 'Xác nhận mở khóa' : 'Xác nhận khóa tài khoản'
        }
        onClose={() => setSelectedUser(null)}
        onConfirm={changeStatus}
        open={Boolean(selectedUser)}
        target={selectedUser ? `${selectedUser.fullName} · ${selectedUser.email}` : undefined}
        title={selectedUser?.status === 'BANNED' ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
      />
    </>
  );
}
