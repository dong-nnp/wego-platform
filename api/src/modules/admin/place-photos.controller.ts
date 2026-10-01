import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { ContentModerationService } from './content-moderation.service';
import { DeletePlacePhotoDto } from './dto/content-moderation.dto';

@ApiTags('places')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid, expired, or inactive session' })
@UseGuards(JwtAuthGuard)
@Controller('places')
export class PlacePhotosController {
  constructor(private readonly moderation: ContentModerationService) {}

  @Delete(':googlePlaceId/photos/:photoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an owned place photo, or moderate it as an administrator' })
  @ApiNoContentResponse()
  deletePhoto(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('googlePlaceId') googlePlaceId: string,
    @Param('photoId', ParseIntPipe) photoId: number,
    @Body() dto?: DeletePlacePhotoDto,
  ): Promise<void> {
    return this.moderation.deletePlacePhoto(actor, googlePlaceId, photoId, dto);
  }
}
