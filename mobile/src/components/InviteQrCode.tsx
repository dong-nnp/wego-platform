import { useMemo } from 'react';
import { View } from 'react-native';
import { createInviteQrMatrix } from '@/lib/invite-qr';

export function InviteQrCode({ value, size = 196 }: { value: string; size?: number }) {
  const matrix = useMemo(() => createInviteQrMatrix(value), [value]);
  // Four white modules around the code; whole pixels keep camera edges sharp.
  const pixel = Math.max(1, Math.floor(size / (matrix.length + 8)));
  const side = (matrix.length + 8) * pixel;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Mã QR mời tham gia chuyến đi WeGo"
      style={{ width: side, height: side, backgroundColor: '#FFFFFF' }}
    >
      {matrix.map((row, y) => {
        const runs: { start: number; length: number }[] = [];
        for (let x = 0; x < row.length; x++) {
          if (!row[x]) continue;
          const start = x;
          while (x + 1 < row.length && row[x + 1]) x++;
          runs.push({ start, length: x - start + 1 });
        }
        return runs.map(({ start, length }) => (
          <View
            key={`${y}-${start}`}
            style={{
              position: 'absolute',
              top: (y + 4) * pixel,
              left: (start + 4) * pixel,
              width: length * pixel,
              height: pixel,
              backgroundColor: '#000000',
            }}
          />
        ));
      })}
    </View>
  );
}
