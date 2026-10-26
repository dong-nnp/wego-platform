import { parseTripInviteToken } from './trip-invite';

/** Pick locally and decode QR contents without uploading the selected image. */
export async function pickTripInviteFromLibrary(): Promise<string | null> {
  const picker = await import('expo-image-picker');
  const result = await picker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: false,
    allowsEditing: false,
    quality: 1,
    preferredAssetRepresentationMode:
      picker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (result.canceled) return null;
  const uri = result.assets[0]?.uri;
  if (!uri) throw new Error('Không đọc được ảnh đã chọn. Vui lòng chọn ảnh khác.');

  const camera = await import('expo-camera');
  const codes = await camera.scanFromURLAsync(uri, ['qr']);
  if (codes.length === 0) {
    throw new Error('Không tìm thấy QR trong ảnh. Hãy chọn ảnh rõ hơn hoặc cắt sát mã QR.');
  }
  const tokens = new Set(
    codes.map(({ data }) => parseTripInviteToken(data)).filter((token) => token !== null),
  );
  if (tokens.size === 0) throw new Error('QR trong ảnh không chứa mã mời WeGo hợp lệ.');
  if (tokens.size > 1) {
    throw new Error('Ảnh chứa nhiều lời mời khác nhau. Hãy chọn ảnh chỉ có một mã QR chuyến đi.');
  }
  return [...tokens][0];
}
