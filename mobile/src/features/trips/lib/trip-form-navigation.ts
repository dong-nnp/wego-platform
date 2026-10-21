export type TripLoadingParams = {
  tripId?: string;
  destination?: string;
  tripName?: string;
  peopleCount?: string;
  days?: string;
  budget?: string;
  transport?: string;
  companion?: string;
  interests?: string;
  startDate?: string;
  selectedPlaceIds?: string;
  travelCompanion?: string;
  transportations?: string;
  arrivalTime?: string;
  returnDepartureTime?: string;
};

export function getTripRetryParams(params: TripLoadingParams) {
  return {
    view: 'create',
    failed: '1',
    failReason:
      'Hệ thống AI gặp sự cố kết nối hoặc quá tải tạm thời. WEGO đã tự động hoàn lại 1 lượt tạo vào tài khoản của bạn.',
    destination: params.destination ?? '',
    tripName: params.tripName ?? params.destination ?? '',
    days: params.days ?? '',
    budget: params.budget ?? '',
    numberOfPeople: params.peopleCount ?? '',
    travelCompanion: params.travelCompanion ?? params.companion ?? '',
    transportations: params.transportations ?? params.transport ?? '',
    arrivalTime: params.arrivalTime ?? '',
    returnDepartureTime: params.returnDepartureTime ?? '',
    interests: params.interests ?? '',
    startDate: params.startDate ?? '',
    selectedPlaceIds: params.selectedPlaceIds ?? '',
  };
}
