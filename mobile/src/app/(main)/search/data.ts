export const INITIAL_HISTORY = [
  'Phú Quốc 4 ngày 3 đêm',
  'Khách sạn view biển Vũng Tàu',
  'Tour trekking Hà Giang',
];

export const SUGGESTIONS = [
  { label: 'Đà Lạt', trend: true },
  { label: 'Cắm trại', trend: false },
  { label: 'Hải sản', trend: false },
  { label: 'Cà phê view đẹp', trend: false },
  { label: 'Staycation', trend: false },
  { label: 'Phố cổ Hội An', trend: false },
];

export const POPULAR_PLACES = [
  {
    id: '1',
    name: 'Đà Lạt',
    searchCount: '1.2k+ lượt tìm kiếm',
    image: 'https://images.unsplash.com/photo-1583258292688-d0213df4a3a8?w=500&auto=format&fit=crop',
    isLarge: true,
  },
  {
    id: '2',
    name: 'Phú Quốc',
    searchCount: '980+ lượt tìm kiếm',
    image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=500&auto=format&fit=crop',
    isLarge: false,
  },
  {
    id: '3',
    name: 'Hội An',
    searchCount: '850+ lượt tìm kiếm',
    image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=500&auto=format&fit=crop',
    isLarge: false,
  },
];

export default function RouteIgnore() { return null; }
