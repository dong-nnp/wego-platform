import { forwardRef, Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AiTripsController, AiConversationsController } from './ai.controller';
import { AiTripPlannerService } from './ai-trip-planner.service';
import { AiConversationService } from './ai-conversation.service';
import { AiCleanupService } from './ai-cleanup.service';
import { GroqService } from './groq.service';
import { AiRateLimiterService } from './ai-rate-limiter.service';
import { PlacesModule } from '../places/places.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    forwardRef(() => PlacesModule), // Export PlacesService cho AiConversationService
  ],
  controllers: [AiTripsController, AiConversationsController],
  providers: [
    AiTripPlannerService,
    AiConversationService,
    AiCleanupService,
    GroqService,
    AiRateLimiterService,
  ],
  exports: [AiTripPlannerService, AiConversationService, GroqService, AiRateLimiterService],
})
export class AiModule {}
