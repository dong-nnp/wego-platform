import { Platform } from 'react-native';
import { apiFetch } from '@/lib/api-client';
import type { UploadImageResponse } from '@/lib/types/api.types';

export interface ImageFileInput {
  uri: string;
  name: string;
  type: string;
}

export function sanitizeMediaFileInput(
  uri: string,
  rawName?: string,
  rawMimeType?: string,
  isVideo = false,
): ImageFileInput {
  let name = rawName || uri.split('/').pop() || (isVideo ? 'video.mp4' : 'image.jpg');
  // Loại bỏ query params khỏi filename nếu có
  name = name.split('?')[0];

  let type = rawMimeType;
  if (!type) {
    const ext = name.split('.').pop()?.toLowerCase();
    if (ext === 'png') type = 'image/png';
    else if (ext === 'webp') type = 'image/webp';
    else if (ext === 'mp4') type = 'video/mp4';
    else if (ext === 'mov') type = 'video/quicktime';
    else if (ext === 'webm') type = 'video/webm';
    else type = isVideo ? 'video/mp4' : 'image/jpeg';
  }

  // Đảm bảo tên file luôn có phần mở rộng
  if (!name.includes('.')) {
    if (type === 'image/png') name += '.png';
    else if (type === 'image/webp') name += '.webp';
    else if (type === 'video/mp4') name += '.mp4';
    else if (type === 'video/quicktime') name += '.mov';
    else if (type === 'video/webm') name += '.webm';
    else name += isVideo ? '.mp4' : '.jpg';
  }

  return { uri, name, type };
}

async function buildFormData(file: ImageFileInput): Promise<FormData> {
  const formData = new FormData();

  if (Platform.OS === 'web') {
    try {
      // Trên Web: fetch local/blob URI để lấy Blob chuẩn cho browser FormData
      const res = await fetch(file.uri);
      const blob = await res.blob();
      formData.append('file', blob, file.name);
    } catch {
      formData.append('file', {
        uri: file.uri,
        name: file.name,
        type: file.type,
      } as any);
    }
  } else {
    // Trên React Native (Android / iOS):
    // Dùng object { uri, name, type } để React Native stream trực tiếp từ bộ nhớ thiết bị.
    // Tránh fetch blob gây overhead base64 và lỗi TypeError trên RN.
    formData.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.type,
    } as any);
  }

  return formData;
}

export const uploadApi = {
  async uploadImage(
    file: ImageFileInput,
    purpose: 'AVATAR' | 'REVIEW' | 'POST_COVER' | 'POST_MEDIA' | 'COMMUNITY' | 'GENERAL' = 'AVATAR',
  ): Promise<UploadImageResponse> {
    const formData = await buildFormData(file);

    return apiFetch<UploadImageResponse>(`/api/v1/upload?purpose=${purpose}`, {
      method: 'POST',
      body: formData,
    });
  },

  async uploadMedia(
    file: ImageFileInput,
    purpose: 'POST_MEDIA' | 'POST_COVER' | 'AVATAR' | 'REVIEW' = 'POST_MEDIA',
  ): Promise<{
    url: string;
    publicId?: string;
    mediaType?: 'IMAGE' | 'VIDEO';
    thumbnailUrl?: string;
  }> {
    const formData = await buildFormData(file);

    return apiFetch<{
      url: string;
      publicId?: string;
      mediaType?: 'IMAGE' | 'VIDEO';
      thumbnailUrl?: string;
    }>(`/api/v1/upload/media?purpose=${purpose}`, {
      method: 'POST',
      body: formData,
    });
  },
};
