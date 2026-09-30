import { apiFetch } from '@/lib/api-client';
import type { UploadImageResponse } from '@/lib/types/api.types';

export interface ImageFileInput {
  uri: string;
  name: string;
  type: string;
}

export const uploadApi = {
  uploadImage(
    file: ImageFileInput,
    purpose: 'avatar' | 'community' | 'general' = 'avatar',
  ): Promise<UploadImageResponse> {
    const formData = new FormData();
    formData.append('file', file as unknown as Blob);

    return apiFetch<UploadImageResponse>(`/api/v1/upload?purpose=${purpose}`, {
      method: 'POST',
      body: formData,
    });
  },

  uploadMedia(
    file: ImageFileInput,
    purpose: 'POST_MEDIA' | 'POST_COVER' | 'AVATAR' | 'REVIEW' = 'POST_MEDIA',
  ): Promise<{ url: string; publicId?: string; mediaType?: 'IMAGE' | 'VIDEO'; thumbnailUrl?: string }> {
    const formData = new FormData();
    formData.append('file', file as unknown as Blob);

    return apiFetch<{ url: string; publicId?: string; mediaType?: 'IMAGE' | 'VIDEO'; thumbnailUrl?: string }>(
      `/api/v1/upload/media?purpose=${purpose}`,
      {
        method: 'POST',
        body: formData,
      },
    );
  },
};
