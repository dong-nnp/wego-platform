export interface HomeCategoryOption {
  id: string;
  label: string;
  icon: string;
}

export const DISCOVERY_CATEGORIES: HomeCategoryOption[] = [
  { id: 'all', label: 'Tất cả', icon: 'sparkles-outline' },
  { id: 'nature', label: 'Thiên nhiên', icon: 'leaf-outline' },
  { id: 'beach', label: 'Biển đảo', icon: 'water-outline' },
  { id: 'city', label: 'Thành phố', icon: 'business-outline' },
  { id: 'culture', label: 'Văn hóa', icon: 'trail-sign-outline' },
];

export const EXPERIENCE_CATEGORIES: HomeCategoryOption[] = [
  { id: 'all', label: 'Tất cả', icon: 'sparkles-outline' },
  { id: 'workshop', label: 'Workshop', icon: 'color-palette-outline' },
  { id: 'craft', label: 'Thủ công', icon: 'cut-outline' },
  { id: 'art', label: 'Nghệ thuật', icon: 'brush-outline' },
  { id: 'sport', label: 'Vận động', icon: 'bicycle-outline' },
  { id: 'cooking', label: 'Ẩm thực', icon: 'restaurant-outline' },
  { id: 'outdoor', label: 'Ngoài trời', icon: 'leaf-outline' },
  { id: 'photobooth', label: 'Photobooth', icon: 'camera-outline' },
];

export const EXPERIENCE_CITIES = [
  { id: 'all', label: 'Toàn quốc' },
  { id: 'Hồ Chí Minh', label: 'TP. HCM' },
  { id: 'Hà Nội', label: 'Hà Nội' },
  { id: 'Đà Lạt', label: 'Đà Lạt' },
  { id: 'Đà Nẵng', label: 'Đà Nẵng' },
];

export const FALLBACK_EXPERIENCES = [
  {
    id: 101,
    activityTitle: 'Tự làm móc khóa hạt nhựa ủi Perler Beads',
    category: 'craft',
    venueName: 'Tiệm Cà Phê Họa Sĩ',
    city: 'Hồ Chí Minh',
    district: 'Quận 3',
    priceRange: '80.000đ - 150.000đ',
    duration: '~1.5 giờ',
    badge: 'Trải nghiệm mới',
    reason: 'Tự tay sắp xếp các hạt nhựa màu sắc rực rỡ và ủi nhiệt để tạo nên móc khóa độc bản.',
    sources: [
      {
        url: 'https://znews.vn/trai-nghiem-lam-hat-nhua-ui-perler-tphcm',
        title: 'Trào lưu tự làm móc khóa hạt nhựa ủi Perler Beads thu hút giới trẻ TP.HCM',
        publishedDate: '2026-09-25T08:00:00.000Z',
        isRecent: true,
      },
    ],
    googlePlaceId: 'ChIJz2xZzUIndTERHq7R_fallback1',
    name: 'Tiệm Cà Phê Họa Sĩ',
    formattedAddress: '42 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    primaryPhoto: {
      url: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?w=500&auto=format&fit=crop',
    },
    displayOrder: 1,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 102,
    activityTitle: 'Tự tay làm một chiếc cốc gốm mộc mạc',
    category: 'craft',
    venueName: 'Xưởng Gốm Bát Tràng',
    city: 'Hà Nội',
    district: 'Gia Lâm',
    priceRange: '150.000đ - 250.000đ',
    duration: '~2 giờ',
    badge: 'Workshop hot',
    reason: 'Trải nghiệm tự xoay bàn gốm, nặn dáng cốc và vẽ men thủ công dưới sự hướng dẫn của nghệ nhân.',
    sources: [
      {
        url: 'https://vnexpress.net/workshop-lam-gom-thu-cong-bat-trang-ha-noi',
        title: 'Tự tay xoay gốm và vẽ men tại xưởng gốm thủ công Bát Tràng Hà Nội',
        publishedDate: '2026-09-26T09:00:00.000Z',
        isRecent: true,
      },
    ],
    googlePlaceId: 'ChIJz2xZzUIndTERHq7R_fallback2',
    name: 'Xưởng Gốm Bát Tràng',
    formattedAddress: 'Làng gốm Bát Tràng, Huyện Gia Lâm, Hà Nội',
    primaryPhoto: {
      url: 'https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?w=500&auto=format&fit=crop',
    },
    displayOrder: 2,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 103,
    activityTitle: 'Chụp ảnh photobooth concept Hàn Quốc 4 góc',
    category: 'photobooth',
    venueName: 'Life Four Cuts Studio',
    city: 'Hồ Chí Minh',
    district: 'Quận 1',
    priceRange: '70.000đ - 100.000đ',
    duration: '~20 phút',
    badge: 'Chụp ảnh hot',
    reason: 'Studio tự chụp với đầy đủ phụ kiện mũ nón đáng yêu, máy in ảnh sắc nét và mã QR tải video hậu trường.',
    sources: [
      {
        url: 'https://kenh14.vn/chuoi-photobooth-concept-han-quoc-chup-anh-lay-lien',
        title: 'Chụp ảnh photobooth phong cách Hàn Quốc lấy liền cực hot',
        publishedDate: '2026-09-27T10:00:00.000Z',
        isRecent: true,
      },
    ],
    googlePlaceId: 'ChIJz2xZzUIndTERHq7R_fallback3',
    name: 'Life Four Cuts Studio',
    formattedAddress: '98 Nguyễn Du, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    primaryPhoto: {
      url: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=500&auto=format&fit=crop',
    },
    displayOrder: 3,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 104,
    activityTitle: 'Trải nghiệm bắn cung thể thao trong nhà',
    category: 'sport',
    venueName: 'Target Archery Club',
    city: 'Hồ Chí Minh',
    district: 'Bình Thạnh',
    priceRange: '100.000đ - 180.000đ',
    duration: '~1 giờ',
    badge: 'Xả stress',
    reason: 'Tập bắn cung cự ly tiêu chuẩn cùng huấn luyện viên, trải nghiệm thể thao xả stress cực hiệu quả.',
    sources: [
      {
        url: 'https://znews.vn/trai-nghiem-ban-cung-the-thao-trong-nha-tphcm',
        title: 'Trải nghiệm bắn cung thể thao trong nhà xả stress cực đỉnh tại TP.HCM',
        publishedDate: '2026-09-28T11:00:00.000Z',
        isRecent: true,
      },
    ],
    googlePlaceId: 'ChIJz2xZzUIndTERHq7R_fallback4',
    name: 'Target Archery Club',
    formattedAddress: '55B Nguyễn Thị Minh Khai, Phường Bến Thành, Quận 1, TP. Hồ Chí Minh',
    primaryPhoto: {
      url: 'https://images.unsplash.com/photo-1511295742362-92c96b124e52?w=500&auto=format&fit=crop',
    },
    displayOrder: 4,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 105,
    activityTitle: 'Workshop làm nến thơm & nước hoa hoa thông',
    category: 'craft',
    venueName: 'Tiệm Nến Rừng Thông',
    city: 'Đà Lạt',
    district: 'Phường 3',
    priceRange: '180.000đ - 280.000đ',
    duration: '~2 giờ',
    badge: 'Thư giãn cao nguyên',
    reason: 'Tự pha chế mùi hương gỗ thông và hoa oải hương trong không gian ấm áp giữa đồi thông Đà Lạt.',
    sources: [
      {
        url: 'https://znews.vn/workshop-lam-nen-thom-va-nuoc-hoa-da-lat',
        title: 'Workshop làm nến thơm tinh dầu hoa thông tại Đà Lạt',
        publishedDate: '2026-09-29T14:00:00.000Z',
        isRecent: true,
      },
    ],
    googlePlaceId: 'ChIJz2xZzUIndTERHq7R_fallback5',
    name: 'Tiệm Nến Rừng Thông',
    formattedAddress: '17 Khởi Nghĩa Bắc Sơn, Phường 10, TP. Đà Lạt',
    primaryPhoto: {
      url: 'https://images.unsplash.com/photo-1603006905003-be475563bc59?w=500&auto=format&fit=crop',
    },
    displayOrder: 5,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 106,
    activityTitle: 'Chèo SUP đón bình minh trên sông Hàn',
    category: 'sport',
    venueName: 'Danang Watersports Club',
    city: 'Đà Nẵng',
    district: 'Sơn Trà',
    priceRange: '150.000đ - 220.000đ',
    duration: '~1.5 giờ',
    badge: 'Ngoài trời',
    reason: 'Trải nghiệm thể thao mặt nước thư thái, ngắm cầu Rồng và thành phố Đà Nẵng bừng sáng trong bình minh.',
    sources: [
      {
        url: 'https://thanhnien.vn/cheo-sup-ngam-hoang-hon-song-sai-gon',
        title: 'Chèo SUP đón bình minh trên sông',
        publishedDate: '2026-09-30T05:00:00.000Z',
        isRecent: true,
      },
    ],
    googlePlaceId: 'ChIJz2xZzUIndTERHq7R_fallback6',
    name: 'Danang Watersports Club',
    formattedAddress: 'Bãi biển Mỹ Khê, Quận Sơn Trà, TP. Đà Nẵng',
    primaryPhoto: {
      url: 'https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=500&auto=format&fit=crop',
    },
    displayOrder: 6,
    updatedAt: new Date().toISOString(),
  },
];

export default function RouteIgnore() {
  return null;
}
