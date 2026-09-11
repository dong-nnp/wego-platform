export const CREDIT_COSTS = {
  GENERATE_TRIP: 1,
  REGENERATE_TRIP: 1,
  EDIT_MESSAGE: 0,          // dùng freeAIEditLimit riêng, không trừ remainingTrips
  BUILD_TRIP_DRAFT: 0,      // miễn phí — chỉ extract context nhẹ
  ADD_SUGGESTED_PLACES: 0,  // miễn phí — không gọi AI nặng, chỉ insert DB
  SUGGESTION_STATUS: 0,     // miễn phí — chỉ update status DB
} as const;

export type CreditAction = keyof typeof CREDIT_COSTS;
