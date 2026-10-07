import { forwardRef, Module } from '@nestjs/common';
import { PlacesController } from './places.controller';
import { PlacesService } from './places.service';
import { GooglePlacesService } from './google-places.service';
import { WikipediaImageService } from './wikipedia-image.service';
import { SerperService } from './serper.service';
import { DiscoveryService } from './discovery.service';
import { ExperienceService } from './experience.service';
import { SourceImageExtractorService } from './source-image-extractor.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { AiModule } from '../ai/ai.module';
import { AdminModule } from '../admin/admin.module';

@Module({
  imports: [PrismaModule, AdminModule, forwardRef(() => AiModule)],
  controllers: [PlacesController],
  providers: [
    PlacesService,
    GooglePlacesService,
    WikipediaImageService,
    SerperService,
    DiscoveryService,
    ExperienceService,
    SourceImageExtractorService,
  ],
  exports: [PlacesService, DiscoveryService, ExperienceService, SourceImageExtractorService],
})
export class PlacesModule {}
