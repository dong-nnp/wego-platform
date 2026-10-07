export type AiStreamStage = 'analyzing' | 'searching_places' | 'generating';

export interface SseStreamEmitter {
  emitStatus(stage: AiStreamStage, message: string): void;
  emitTextDelta(delta: string): void;
  emitItineraryCard(proposal: any): void;
  emitDayPlanOptions(options: any[]): void;
  emitSuggestedPlaces(places: any[]): void;
  emitDone(messageId: number): void;
  emitError(errorMessage: string): void;
}

export interface StreamEventData {
  type:
    | 'status'
    | 'text_delta'
    | 'itinerary_card'
    | 'day_plan_options'
    | 'suggested_places'
    | 'done'
    | 'error';
  stage?: AiStreamStage;
  message?: string;
  delta?: string;
  proposal?: any;
  options?: any[];
  places?: any[];
  messageId?: number;
  success?: boolean;
}
