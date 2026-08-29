import {
  Controller,
  Get,
  Post,
  Delete,
  Query,
  Param,
  Body,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiParam } from '@nestjs/swagger';
import { PlacesService, SeedPlaceItem } from './places.service';
import { SearchPlacesDto, AddPlacePhotoDto } from './dto/places.dto';

@ApiTags('places')
@Controller('places')
export class PlacesController {
  constructor(private readonly placesService: PlacesService) {}

  // GET /places/search?q=cafe+hanoi&limit=10
  @Get('search')
  @ApiOperation({ summary: 'Tìm kiếm địa điểm' })
  search(@Query() dto: SearchPlacesDto) {
    return this.placesService.search(dto.q, dto.limit);
  }

  // POST /places/seed  — import seed data vào DB
  @Post('seed')
  @ApiOperation({ summary: 'Import seed data (place photos) vào DB' })
  seed(@Body() items: SeedPlaceItem[]) {
    return this.placesService.seedPlaces(items);
  }

  // GET /places/:googlePlaceId
  @Get(':googlePlaceId')
  @ApiOperation({ summary: 'Chi tiết địa điểm + ảnh + review summary' })
  @ApiParam({ name: 'googlePlaceId', example: 'ChIJlclXM5WrNTERDqL5tGu_ugE' })
  getDetail(@Param('googlePlaceId') googlePlaceId: string) {
    return this.placesService.getByGooglePlaceId(googlePlaceId);
  }

  // GET /places/:googlePlaceId/photos
  @Get(':googlePlaceId/photos')
  @ApiOperation({ summary: 'Danh sách ảnh của địa điểm' })
  getPhotos(@Param('googlePlaceId') googlePlaceId: string) {
    return this.placesService.getPhotos(googlePlaceId);
  }

  // POST /places/:googlePlaceId/photos
  @Post(':googlePlaceId/photos')
  @ApiOperation({ summary: 'Upload ảnh vào gallery địa điểm' })
  addPhoto(
    @Param('googlePlaceId') googlePlaceId: string,
    @Body() dto: AddPlacePhotoDto,
  ) {
    return this.placesService.addPhoto(googlePlaceId, dto.userId, dto.photoUrl);
  }

  // DELETE /places/:googlePlaceId/photos/:photoId?userId=1
  @Delete(':googlePlaceId/photos/:photoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xóa ảnh của mình khỏi gallery địa điểm' })
  deletePhoto(
    @Param('googlePlaceId') googlePlaceId: string,
    @Param('photoId', ParseIntPipe) photoId: number,
    @Query('userId', ParseIntPipe) userId: number,
  ) {
    return this.placesService.deletePhoto(googlePlaceId, photoId, userId);
  }
}
