const { PrismaClient } = require('d:/wego-plaform/wego-platform/node_modules/@prisma/client');
const prisma = new PrismaClient();

const TRENDING_PLACES = [
  {
    googlePlaceId: 'wego_mang_den_region',
    name: 'Thị trấn Măng Đen',
    formattedAddress: 'Huyện Kon Plông, Kon Tum, Việt Nam',
    latitude: 14.6006,
    longitude: 108.2936,
    placeType: 'REGION',
    category: 'nature',
    badge: 'Đang được quan tâm',
    reason:
      'Mùa săn mây và hoa dã quỳ nở rộ thu hút đông đảo du khách trẻ trải nghiệm không khí se lạnh Tây Nguyên.',
    photoUrl:
      'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&auto=format&fit=crop',
    sources: [
      {
        sourceId: 'src_1',
        url: 'https://vnexpress.net/du-lich-mang-den-mua-san-may-dep-nhat-nam',
        title: 'Măng Đen vào mùa săn mây và hoa dã quỳ đẹp ngỡ ngàng',
        publishedDate: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
        isRecent: true,
      },
      {
        sourceId: 'src_2',
        url: 'https://thanhnien.vn/kham-pha-thung-lung-thong-mang-den',
        title: 'Top điểm đến bình yên chữa lành tại Măng Đen',
        publishedDate: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString(),
        isRecent: true,
      },
    ],
  },
  {
    googlePlaceId: 'wego_doi_che_cau_dat',
    name: 'Đồi chè Cầu Đất Farm',
    formattedAddress: 'Thôn Cầu Đất, Xã Xuân Trường, TP. Đà Lạt, Lâm Đồng, Việt Nam',
    latitude: 11.9056,
    longitude: 108.5286,
    placeType: 'SPECIFIC',
    category: 'nature',
    badge: 'Đang được quan tâm',
    reason:
      'Các vườn hồng trĩu quả quanh đồi chè đang là tâm điểm check-in gây sốt cộng đồng du lịch những tuần gần đây.',
    photoUrl:
      'https://images.unsplash.com/photo-1583258292688-d0213df4a3a8?w=800&auto=format&fit=crop',
    sources: [
      {
        sourceId: 'src_3',
        url: 'https://znews.vn/du-lich-da-lat-trai-nghiem-mua-hong-chin-cau-dat',
        title: 'Đà Lạt mùa hồng chín Cầu Đất gây sốt trên mạng xã hội',
        publishedDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
        isRecent: true,
      },
    ],
  },
  {
    googlePlaceId: 'wego_phu_quoc_region',
    name: 'Đảo Ngọc Phú Quốc',
    formattedAddress: 'TP. Phú Quốc, Kiên Giang, Việt Nam',
    latitude: 10.2899,
    longitude: 103.984,
    placeType: 'REGION',
    category: 'beach',
    badge: 'Đang được quan tâm',
    reason:
      'Thời tiết chuyển sang mùa biển êm, nước trong xanh như ngọc bích, thích hợp cho các chuyến nghỉ dưỡng biển.',
    photoUrl:
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&auto=format&fit=crop',
    sources: [
      {
        sourceId: 'src_4',
        url: 'https://tuoitre.vn/phu-quoc-vao-mua-bien-em-dep-nhat-trong-nam',
        title: 'Phú Quốc bước vào mùa biển lặng, nước trong vắt',
        publishedDate: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
        isRecent: true,
      },
    ],
  },
  {
    googlePlaceId: 'wego_ta_xua_region',
    name: 'Đỉnh Mây Tà Xùa',
    formattedAddress: 'Huyện Bắc Yên, Sơn La, Việt Nam',
    latitude: 21.2858,
    longitude: 104.4533,
    placeType: 'REGION',
    category: 'nature',
    badge: 'Đang được quan tâm',
    reason:
      'Tỷ lệ gặp biển mây cuồn cuộn cao kỷ lục tại Sống lưng Khủng long và Mỏm Cá Heo thu hút hàng ngàn phượt thủ.',
    photoUrl:
      'https://images.unsplash.com/photo-1519681393784-d120267933ba?w=800&auto=format&fit=crop',
    sources: [
      {
        sourceId: 'src_5',
        url: 'https://kenh14.vn/kham-pha-ta-xua-mua-bien-may-bong-benh',
        title: 'Tà Xùa Sơn La bồng bềnh mùa săn mây lý tưởng cuối năm',
        publishedDate: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
        isRecent: true,
      },
    ],
  },
  {
    googlePlaceId: 'wego_trang_an_complex',
    name: 'Quần thể danh thắng Tràng An',
    formattedAddress: 'Ninh Xuân, Hoa Lư, Ninh Bình, Việt Nam',
    latitude: 20.2506,
    longitude: 105.908,
    placeType: 'SPECIFIC',
    category: 'culture',
    badge: 'Đang được quan tâm',
    reason:
      'Khu du lịch sinh thái di sản thiên nhiên thế giới liên tục dẫn đầu lượng tìm kiếm trải nghiệm văn hóa sông nước.',
    photoUrl:
      'https://images.unsplash.com/photo-1528127269322-539801943592?w=800&auto=format&fit=crop',
    sources: [
      {
        sourceId: 'src_6',
        url: 'https://thanhnien.vn/du-lich-ninh-binh-kham-pha-trang-an-thu-hut-khach-quoc-te',
        title: 'Tràng An Ninh Bình lọt top điểm đến thiên nhiên ngoạn mục',
        publishedDate: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString(),
        isRecent: true,
      },
    ],
  },
  {
    googlePlaceId: 'ChIJXTOF7sCrNTERY3MOxYpAo_w', // Café Giảng thật trong DB
    name: 'Café Giảng - Cà phê Trứng',
    formattedAddress: '39 P. Nguyễn Hữu Huân, Phố cổ Hà Nội, Hoàn Kiếm, Hà Nội, Việt Nam',
    latitude: 21.0336,
    longitude: 105.8546,
    placeType: 'SPECIFIC',
    category: 'city',
    badge: 'Đang được quan tâm',
    reason:
      'Món cà phê trứng truyền thống lâu đời được đông đảo du khách trong và ngoài nước xếp hàng thưởng thức mùa thu Hà Nội.',
    photoUrl:
      'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800&auto=format&fit=crop',
    sources: [
      {
        sourceId: 'src_7',
        url: 'https://dantri.com.vn/du-lich/ca-phe-trung-ha-noi-diem-hen-khong-the-bo-qua',
        title: 'Nét văn hóa cà phê phố cổ Hà Nội vào mùa thu',
        publishedDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
        isRecent: true,
      },
    ],
  },
];

async function main() {
  console.log('Bắt đầu seed dữ liệu Discovery Places...');

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 ngày

  const discoveryRecords = [];

  for (let idx = 0; idx < TRENDING_PLACES.length; idx++) {
    const item = TRENDING_PLACES[idx];

    // 1. Upsert PlaceCache
    let placeCache = await prisma.placeCache.findUnique({
      where: { googlePlaceId: item.googlePlaceId },
    });

    if (!placeCache) {
      placeCache = await prisma.placeCache.create({
        data: {
          googlePlaceId: item.googlePlaceId,
          name: item.name,
          formattedAddress: item.formattedAddress,
          latitude: item.latitude,
          longitude: item.longitude,
          isCurated: true,
          photos: {
            create: [
              {
                url: item.photoUrl,
                isPrimary: true,
                source: 'SEED_UNSPLASH',
              },
            ],
          },
        },
      });
      console.log(`Đã tạo mới PlaceCache: [id=${placeCache.id}] ${item.name}`);
    } else {
      console.log(`Đã tìm thấy PlaceCache có sẵn: [id=${placeCache.id}] ${item.name}`);
    }

    discoveryRecords.push({
      googlePlaceId: item.googlePlaceId,
      placeCacheId: placeCache.id,
      placeType: item.placeType,
      badge: item.badge,
      reason: item.reason,
      category: item.category,
      sources: item.sources,
      displayOrder: idx,
      generatedAt: now,
      expiresAt,
      isActive: true,
    });
  }

  // 2. Transaction atomic swap
  await prisma.$transaction(async (tx) => {
    await tx.discoveryPlace.updateMany({
      where: { isActive: true },
      data: { isActive: false },
    });

    await tx.discoveryPlace.createMany({
      data: discoveryRecords,
    });
  });

  const totalActive = await prisma.discoveryPlace.count({ where: { isActive: true } });
  console.log(`✅ Seed thành công ${totalActive} địa điểm DiscoveryPlace active!`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
