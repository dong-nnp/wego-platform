export interface DetailedReview {
  id: string;
  user: string;
  avatar: string;
  date: string;
  rating: number;
  text: string;
  images?: string[];
}

export const MOCK_SUMMARY = {
  averageRating: 4.8,
  totalReviews: '1.248 đánh giá',
  starsDistribution: [
    { star: 5, percentage: 75 },
    { star: 4, percentage: 15 },
    { star: 3, percentage: 5 },
    { star: 2, percentage: 3 },
    { star: 1, percentage: 2 },
  ],
};

export const MOCK_DETAILED_REVIEWS: DetailedReview[] = [
  {
    id: 'dr1',
    user: 'Minh Anh Lê',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop',
    date: '12 thg 10, 2023',
    rating: 5.0,
    text: 'Trải nghiệm tuyệt vời! Không gian rừng thông rất chill, nhân viên nhiệt tình hỗ trợ nướng thịt tại bàn.',
    images: [
      'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&auto=format&fit=crop',
      'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&auto=format&fit=crop',
      'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=300&auto=format&fit=crop',
    ],
  },
  {
    id: 'dr2',
    user: 'Linh Chi',
    avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&auto=format&fit=crop',
    date: '08 thg 10, 2023',
    rating: 4.5,
    text: 'Tối ăn no ne, đi cả nhà vừa túi tiền lại rẻ, chất lượng không lo, không cần bàn cãi.',
    images: [
      'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=300&auto=format&fit=crop',
      'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=300&auto=format&fit=crop',
    ],
  },
  {
    id: 'dr3',
    user: 'Tuấn Đạt',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&auto=format&fit=crop',
    date: '01 thg 10, 2023',
    rating: 5.0,
    text: 'Ngon miệng.',
  },
];

export const FILTER_TABS = ['Mới nhất', 'Đánh giá cao', 'Có hình ảnh'];

export default function RouteIgnore() { return null; }
