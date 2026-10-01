export const TOURS = [
  {
    id: '1',
    title: 'Đà Lạt Tour',
    duration: '4 Ngày 3 Đêm',
    location: 'Lâm Đồng, Việt Nam',
    price: '4.5tr đ',
    priceType: 'TRỌN GÓI',
    coverImage:
      'https://images.unsplash.com/photo-1448375240586-882707db888b?w=800&auto=format&fit=crop',
    author: {
      name: 'Minh Anh',
      avatar:
        'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop',
    },
    likes: '1.2k',
    copies: '450',
    isGridImage: false,
  },
  {
    id: '2',
    title: 'Hoài niệm Hội An 3 ngày',
    duration: '3 Ngày 2 Đêm',
    location: 'Quảng Nam, Việt Nam',
    price: '2.8tr đ',
    priceType: 'CHI PHÍ LẺ',
    gridImages: {
      left: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=500&auto=format&fit=crop',
      topRight:
        'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=500&auto=format&fit=crop',
      bottomRight:
        'https://images.unsplash.com/photo-1616422285623-13ff0162193c?w=500&auto=format&fit=crop',
    },
    author: {
      name: 'Lê Nam',
      avatar:
        'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&auto=format&fit=crop',
    },
    likes: '890',
    copies: '312',
    isGridImage: true,
  },
  {
    id: '3',
    title: 'Chinh phục đỉnh Fansipan',
    duration: '5 Ngày 4 Đêm',
    location: 'Sapa, Lào Cai',
    price: '5.2tr đ',
    priceType: 'TRỌN GÓI',
    coverImage:
      'https://images.unsplash.com/photo-1528127269322-539801943592?w=800&auto=format&fit=crop',
    author: {
      name: 'Thảo Linh',
      avatar:
        'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&auto=format&fit=crop',
    },
    likes: '2.5k',
    copies: '1.1k',
    isGridImage: false,
  },
];

export default function RouteIgnore() {
  return null;
}
