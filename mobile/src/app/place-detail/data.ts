export interface Review {
  id: string;
  user: string;
  avatar: string;
  rating: number;
  text: string;
  date: string;
}

export const REVIEWS: Review[] = [
  { id: '1', user: 'Minh T.', avatar: '👨', rating: 5, text: 'Địa điểm tuyệt vời! Phong cảnh đẹp như tranh vẽ.', date: '2 ngày trước' },
  { id: '2', user: 'Linh N.', avatar: '👩', rating: 4, text: 'Rất xứng đáng để ghé thăm. Sẽ quay lại!', date: '1 tuần trước' },
];

export const HIGHLIGHTS = ['Nghỉ dưỡng', 'Du thuyền', 'Khám phá hang'];

export const EXPERIENCES = [
  {
    id: 'exp1',
    title: 'Ngủ đêm trên du thuyền',
    sub: 'Trải nghiệm 5 sao trên vịnh',
    image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=500&auto=format&fit=crop',
    isLarge: true,
  },
  {
    id: 'exp2',
    title: 'Chèo thuyền Kayak',
    image: 'https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=500&auto=format&fit=crop',
    isLarge: false,
  },
  {
    id: 'exp3',
    title: 'Thăm hang Sửng Sốt',
    image: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=500&auto=format&fit=crop',
    isLarge: false,
  },
];

export const GALLERY = [
  'https://images.unsplash.com/photo-1524413840807-0c3cb6fa808d?w=500&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=500&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1509060464153-4466739f78ad?w=500&auto=format&fit=crop',
];

export default function RouteIgnore() { return null; }
