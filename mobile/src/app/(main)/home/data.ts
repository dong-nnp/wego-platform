export const FILTER_CATEGORIES = [
  { label: 'Tất cả', icon: 'apps-outline', active: true },
  { label: 'Biển đảo', icon: 'water-outline', active: false },
  { label: 'Thành phố', icon: 'business-outline', active: false },
  { label: 'Thiên nhiên', icon: 'leaf-outline', active: false },
];

export const AI_SUGGESTIONS = [
  {
    id: '1',
    badge: 'AI Hợp nhất',
    title: 'Đà Lạt mộng mơ',
    desc: "Dựa trên sở thích 'Chữa lành' và 'Cà phê' của bạn...",
    price: '3.200.000đ/khách',
    rating: '4.9',
    image: 'https://images.unsplash.com/photo-1583258292688-d0213df4a3a8?w=500&auto=format&fit=crop',
  },
  {
    id: '2',
    badge: 'Xu hướng',
    title: 'Phú Quốc nắng gió',
    desc: 'Khám phá thiên đường đảo ngọc đầy nắng...',
    price: '5.500.000đ/khách',
    rating: '4.8',
    image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=500&auto=format&fit=crop',
  },
];

export const POPULAR_PLACES = [
  {
    id: '1',
    name: 'Vịnh Hạ Long',
    tag: 'DI SẢN THẾ GIỚI',
    image: 'https://images.unsplash.com/photo-1524413840807-0c3cb6fa808d?w=800&auto=format&fit=crop',
    isLarge: true,
  },
  {
    id: '2',
    name: 'Hội An',
    image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=500&auto=format&fit=crop',
    isLarge: false,
  },
  {
    id: '3',
    name: 'Sài Gòn',
    image: 'https://images.unsplash.com/photo-1509060464153-4466739f78ad?w=500&auto=format&fit=crop',
    isLarge: false,
  },
];

export const COMMUNITY_PLANS = [
  {
    id: '1',
    title: 'Đà Nẵng Tour',
    tag: 'Ẩm thực',
    info: '3 ngày • 12 địa điểm',
    joinedText: '+120 người tham gia',
    image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=500&auto=format&fit=crop',
    tagColor: '#D1FAE5',
    tagTextColor: '#065F46',
  },
  {
    id: '2',
    title: 'Đà Lạt Tour',
    tag: 'Khám phá',
    info: '5 ngày • 5 địa điểm',
    joinedText: '+85 người tham gia',
    image: 'https://images.unsplash.com/photo-1501555088652-021faa106b9b?w=500&auto=format&fit=crop',
    tagColor: '#DBEAFE',
    tagTextColor: '#1E40AF',
  },
];

export default function RouteIgnore() { return null; }
