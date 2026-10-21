/**
 * Bỏ dấu tiếng Việt + lowercase, dùng để tạo cột searchText.
 * "Hồ Hoàn Kiếm" → "ho hoan kiem"
 */
export function stripDiacritics(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // bỏ dấu thanh (sắc, huyền, hỏi, ngã, nặng)
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/**
 * Trích xuất danh sách từ khóa tìm kiếm và các bí danh (aliases) của điểm đến tại Việt Nam.
 * Xử lý tất cả các biến thể: "Hồ Chí Minh", "Sài Gòn", "TP.HCM", "thành phố hồ chí minh", "tp hcm", v.v.
 */
export function getDestinationSearchTerms(dest?: string | null): string[] {
  if (!dest || !dest.trim()) return [];
  const raw = dest.trim();
  const lower = raw.toLowerCase();
  const norm = stripDiacritics(lower);

  // Bóc tách các tiền tố hành chính phổ biến: "thành phố", "tp.", "tp", "tỉnh", "thị xã", "quận", "huyện"
  const cleanedNorm = norm
    .replace(/^(thanh pho|tp\.|tp|tinh|thi xa|quan|huyen)\s+/i, '')
    .trim();
  const cleanedRaw = raw
    .replace(/^(thành phố|tp\.|tp|tỉnh|thị xã|quận|huyện)\s+/i, '')
    .trim();

  const terms = new Set<string>();
  if (raw) terms.add(raw);
  if (cleanedRaw) terms.add(cleanedRaw);
  if (norm) terms.add(norm);
  if (cleanedNorm) terms.add(cleanedNorm);

  // Nhận diện và mở rộng alias cho các trung tâm du lịch lớn tại Việt Nam
  // 1. Hồ Chí Minh / Sài Gòn
  const isHcm =
    cleanedNorm === 'hcm' ||
    cleanedNorm.includes('ho chi minh') ||
    cleanedNorm.includes('sai gon') ||
    norm.includes('ho chi minh') ||
    norm.includes('sai gon') ||
    norm === 'tp hcm' ||
    norm === 'tp.hcm' ||
    norm === 'hcm';

  if (isHcm) {
    terms.add('Hồ Chí Minh');
    terms.add('ho chi minh');
    terms.add('Sài Gòn');
    terms.add('sai gon');
    terms.add('TP.HCM');
    terms.add('tp.hcm');
    terms.add('TP Hồ Chí Minh');
    terms.add('Thành phố Hồ Chí Minh');
  }

  // 2. Hà Nội
  if (cleanedNorm.includes('ha noi') || norm.includes('ha noi')) {
    terms.add('Hà Nội');
    terms.add('ha noi');
    terms.add('Thành phố Hà Nội');
  }

  // 3. Đà Nẵng
  if (cleanedNorm.includes('da nang') || norm.includes('da nang')) {
    terms.add('Đà Nẵng');
    terms.add('da nang');
    terms.add('Thành phố Đà Nẵng');
  }

  // 4. Phú Quốc / Kiên Giang
  if (
    cleanedNorm.includes('phu quoc') ||
    cleanedNorm.includes('kien giang') ||
    norm.includes('phu quoc') ||
    norm.includes('kien giang')
  ) {
    terms.add('Phú Quốc');
    terms.add('phu quoc');
    terms.add('Kiên Giang');
    terms.add('kien giang');
  }

  // 5. Đà Lạt / Lâm Đồng
  if (
    cleanedNorm.includes('da lat') ||
    cleanedNorm.includes('lam dong') ||
    norm.includes('da lat') ||
    norm.includes('lam dong')
  ) {
    terms.add('Đà Lạt');
    terms.add('da lat');
    terms.add('Lâm Đồng');
    terms.add('lam dong');
  }

  // 6. Nha Trang / Khánh Hòa
  if (
    cleanedNorm.includes('nha trang') ||
    cleanedNorm.includes('khanh hoa') ||
    norm.includes('nha trang') ||
    norm.includes('khanh hoa')
  ) {
    terms.add('Nha Trang');
    terms.add('nha trang');
    terms.add('Khánh Hòa');
    terms.add('khanh hoa');
  }

  // 7. Vũng Tàu / Bà Rịa
  if (
    cleanedNorm.includes('vung tau') ||
    cleanedNorm.includes('ba ria') ||
    norm.includes('vung tau') ||
    norm.includes('ba ria')
  ) {
    terms.add('Vũng Tàu');
    terms.add('vung tau');
    terms.add('Bà Rịa');
    terms.add('ba ria');
  }

  // 8. Hội An / Quảng Nam
  if (
    cleanedNorm.includes('hoi an') ||
    cleanedNorm.includes('quang nam') ||
    norm.includes('hoi an') ||
    norm.includes('quang nam')
  ) {
    terms.add('Hội An');
    terms.add('hoi an');
    terms.add('Quảng Nam');
    terms.add('quang nam');
  }

  // 9. Huế / Thừa Thiên Huế
  if (
    cleanedNorm.includes('hue') ||
    cleanedNorm.includes('thua thien') ||
    norm.includes('hue') ||
    norm.includes('thua thien')
  ) {
    terms.add('Huế');
    terms.add('hue');
    terms.add('Thừa Thiên Huế');
    terms.add('thua thien hue');
  }

  return Array.from(terms).filter((t) => t && t.length >= 2);
}
