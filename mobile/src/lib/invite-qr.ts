import createQrCode from 'qrcode-generator';

/** Generated on-device; no QR service receives the private invitation link. */
export function createInviteQrMatrix(value: string): boolean[][] {
  const qr = createQrCode(0, 'M');
  qr.addData(value, 'Byte');
  qr.make();
  const count = qr.getModuleCount();
  return Array.from({ length: count }, (_, y) =>
    Array.from({ length: count }, (_, x) => qr.isDark(y, x)),
  );
}
