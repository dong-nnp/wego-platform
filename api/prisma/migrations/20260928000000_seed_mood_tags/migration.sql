-- Seed initial mood tags for place categorization and filtering
INSERT INTO "Tag" ("name", "description", "createdAt")
VALUES
  ('chill', 'Không gian yên tĩnh, thư giãn', CURRENT_TIMESTAMP),
  ('couple', 'Phù hợp cho cặp đôi, lãng mạn', CURRENT_TIMESTAMP),
  ('family', 'Thân thiện gia đình, có chỗ cho trẻ em', CURRENT_TIMESTAMP),
  ('study', 'Phù hợp làm việc, học tập', CURRENT_TIMESTAMP),
  ('photo', 'View đẹp, nhiều góc chụp ảnh', CURRENT_TIMESTAMP),
  ('explore', 'Khám phá, trải nghiệm mới', CURRENT_TIMESTAMP),
  ('luxury', 'Sang trọng, cao cấp', CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;
