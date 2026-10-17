/** Match the current-password/new-password contract of the BE ChangePasswordDto. */
export function validateChangePassword(
  currentPassword: string,
  newPassword: string,
  confirmation: string,
): string | null {
  if (!currentPassword) return 'Vui lòng nhập mật khẩu hiện tại.';
  if (currentPassword.length > 255) return 'Mật khẩu hiện tại không được vượt quá 255 ký tự.';
  if (!newPassword) return 'Vui lòng nhập mật khẩu mới.';
  if (newPassword.length > 255) return 'Mật khẩu mới không được vượt quá 255 ký tự.';
  if (
    newPassword.length < 8 ||
    !/[a-z]/.test(newPassword) ||
    !/[A-Z]/.test(newPassword) ||
    !/[0-9]/.test(newPassword) ||
    !/[^a-zA-Z0-9]/.test(newPassword)
  ) {
    return 'Mật khẩu mới phải từ 8 ký tự, bao gồm chữ hoa, chữ thường, số và ký tự đặc biệt.';
  }
  if (newPassword === currentPassword)
    return 'Mật khẩu mới không được trùng với mật khẩu hiện tại.';
  if (newPassword !== confirmation) return 'Mật khẩu xác nhận không khớp.';
  return null;
}
