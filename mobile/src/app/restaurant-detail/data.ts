export interface Review {
  id: string;
  user: string;
  avatar: string;
  rating: number;
  text: string;
  date: string;
}

export const RESTAURANT_REVIEWS: Review[] = [
  {
    id: 'r1',
    user: 'Minh Anh Lê',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop',
    rating: 5,
    text: 'Trải nghiệm tuyệt vời! Không gian rừng thông rất chill, nhân viên nhiệt tình hỗ trợ nướng thịt tại bàn.',
    date: '12 thg 10, 2023',
  },
];

export const GALLERY_IMAGES = [
  'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=500&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=500&auto=format&fit=crop',
];

export const RATING_CATEGORIES = [
  { label: 'Món ăn', score: '4.9/5.0', icon: 'restaurant-outline' },
  { label: 'Phục vụ', score: '4.5/5.0', icon: 'person-outline' },
  { label: 'Giá cả', score: '4.2/5.0', icon: 'cash-outline' },
  { label: 'Không gian', score: '5.0/5.0', icon: 'leaf-outline' },
];

export default function RouteIgnore() { return null; }
