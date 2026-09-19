export interface WriteReviewParams {
  name: string;
  location: string;
  image?: string;
}

export const MOCK_RESTAURANT_INFO = {
  name: 'Tiệm nướng trong rừng',
  location: 'Đà Lạt, Lâm Đồng',
  image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=120&auto=format&fit=crop',
};

export const MOCK_SELECTED_PHOTOS = [
  'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=200&auto=format&fit=crop',
];

export default function RouteIgnore() { return null; }
