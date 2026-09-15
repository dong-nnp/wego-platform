export interface RestaurantCard {
  id: string;
  name: string;
  badge: string;
  rating: number;
  description: string;
  price: string;
  image: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text?: string;
  highlightText?: string;
  time: string;
  cards?: RestaurantCard[];
  tip?: string;
  hasActions?: boolean;
}

export const INITIAL_CHAT_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-1',
    role: 'user',
    text: 'Tôi có 400K thì đi Đà Lạt quán nào hợp và ngon?',
    time: '10:42 AM',
  },
  {
    id: 'msg-2',
    role: 'assistant',
    text: 'Chào bạn! Với ngân sách ',
    highlightText: '400.000 VNĐ',
    time: '10:42 AM',
    cards: [
      {
        id: 'card-1',
        name: 'Lẩu Bắp Hoa',
        badge: 'PHỔ BIẾN',
        rating: 4.8,
        description: 'Nổi tiếng với lẩu bò bắp hoa nước dùng thanh ngọt đậm đà...',
        price: '~150k – 200k / người',
        image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=500&auto=format&fit=crop',
      },
      {
        id: 'card-2',
        name: 'Tiệm Gà Nướng Rừng',
        badge: 'VIEW ĐẸP',
        rating: 4.7,
        description: 'Trải nghiệm ăn gà nướng cơm lam giữa không gian đồi thông thơ mộng...',
        price: '~120k – 180k / người',
        image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=500&auto=format&fit=crop',
      },
      {
        id: 'card-3',
        name: 'Bánh Căn Lệ',
        badge: 'NGON RẺ',
        rating: 4.9,
        description: 'Bánh căn giòn rụm xíu mại trứng lòng đào đặc sản sáng Đà Lạt trứ danh...',
        price: '~40k – 60k / người',
        image: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=500&auto=format&fit=crop',
      },
    ],
    tip: 'Tip: Bạn có thể kết hợp Lẩu Bắp Hoa (tối) và Bánh Căn (sáng mai) để tối ưu ngân sách mà vẫn ăn cực ngon!',
    hasActions: true,
  },
];

export const SUGGESTIONS = [
  'Gợi ý 3 ngày ở Đà Nẵng',
  'Địa điểm check-in Hà Nội',
  'Chi phí đi Phú Quốc',
];

export default function RouteIgnore() {
  return null;
}
