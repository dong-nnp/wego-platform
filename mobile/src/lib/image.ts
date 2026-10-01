export const DEFAULT_PLACE_COVER =
  'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&auto=format&fit=crop';

const WIKIMEDIA_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 10; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

/**
 * Trả về source object chuẩn cho React Native <Image>
 * Tự động gắn User-Agent cho các URL từ Wikimedia để tránh lỗi 403 Forbidden trên Android OkHttp.
 */
export function getSafeImageSource(url?: string | null, fallback = DEFAULT_PLACE_COVER) {
  const uri = (url && url.trim().length > 0 ? url.trim() : fallback);

  if (uri.includes('wikimedia.org')) {
    return {
      uri,
      headers: {
        'User-Agent': WIKIMEDIA_USER_AGENT,
      },
    };
  }

  return { uri };
}
