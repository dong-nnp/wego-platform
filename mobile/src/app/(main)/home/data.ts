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

export default function RouteIgnore() { return null; }
