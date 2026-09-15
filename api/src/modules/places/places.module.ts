import { Module } from '@nestjs/common';
import { PlacesController } from './places.controller';
import { PlacesService } from './places.service';
import { GooglePlacesService } from './google-places.service';
import { WikipediaImageService } from './wikipedia-image.service';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [PlacesController],
  providers: [PlacesService, GooglePlacesService, WikipediaImageService],
  exports: [PlacesService],
})
export class PlacesModule {}
