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
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  ParseFilePipe,
  MaxFileSizeValidator,
  FileTypeValidator,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiParam, ApiConsumes, ApiBody, ApiBearerAuth } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role } from '@prisma/client';
import { PlacesService, SeedPlaceItem } from './places.service';
import { SearchPlacesDto } from './dto/places.dto';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';

@ApiTags('places')
@Controller('places')
export class PlacesController {
  constructor(
    private readonly placesService: PlacesService,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  // GET /places/search?q=cafe+hanoi&limit=10
  @Get('search')
  @ApiOperation({ summary: 'Tìm kiếm địa điểm' })
  search(@Query() dto: SearchPlacesDto) {
    return this.placesService.search(dto.q, dto.limit);
  }

  // POST /places/seed  — import seed data vào DB (admin)
  @Post('seed')
  @Roles(Role.ADMIN)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Import seed data (place photos) vào DB (admin)' })
  seed(@Body() items: SeedPlaceItem[]) {
    return this.placesService.seedPlaces(items);
  }

  // POST /places/cleanup — dọn cache cũ (admin, mặc định dry-run)
  @Post('cleanup')
  @Roles(Role.ADMIN)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Dọn cache cũ > 6 tháng (admin, mặc định dry-run)' })
  @ApiQuery({ name: 'dryRun', required: false, example: 'true', description: 'true = chỉ liệt kê, false = xóa thật' })
  cleanup(@Query('dryRun') dryRun?: string) {
    const isDryRun = dryRun !== 'false';
    return this.placesService.cleanupStaleRecords(isDryRun);
  }

  // POST /places/:googlePlaceId/refresh — Admin force refresh cache
  @Post(':googlePlaceId/refresh')
  @Roles(Role.ADMIN)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Force refresh cache từ Google (admin)' })
  @ApiParam({ name: 'googlePlaceId', example: 'ChIJlclXM5WrNTERDqL5tGu_ugE' })
  forceRefresh(@Param('googlePlaceId') googlePlaceId: string) {
    return this.placesService.forceRefresh(googlePlaceId);
  }

  // POST /places/:googlePlaceId/report — User báo thông tin sai
  @Post(':googlePlaceId/report')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Báo cáo thông tin sai → trigger refresh sớm' })
  @ApiParam({ name: 'googlePlaceId', example: 'ChIJlclXM5WrNTERDqL5tGu_ugE' })
  reportInaccuracy(@Param('googlePlaceId') googlePlaceId: string) {
    return this.placesService.reportInaccuracy(googlePlaceId);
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

  // POST /places/:googlePlaceId/upload
  @Post(':googlePlaceId/upload')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Upload file ảnh cho địa điểm' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  async uploadPhoto(
    @Param('googlePlaceId') googlePlaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 5 * 1024 * 1024 }), // 5MB
          new FileTypeValidator({ fileType: /(jpg|jpeg|png|webp)$/i }),
        ],
      }),
    ) file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Vui lòng đính kèm file ảnh');
    }
    
    // Upload lên Cloudinary
    const photoUrl = await this.cloudinaryService.uploadFile(file);
    
    // Lưu URL vào database
    return this.placesService.addPhoto(googlePlaceId, user.id, photoUrl);
  }

  // DELETE /places/:googlePlaceId/photos/:photoId
  @Delete(':googlePlaceId/photos/:photoId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xóa ảnh khỏi gallery địa điểm (chủ ảnh hoặc admin)' })
  deletePhoto(
    @Param('googlePlaceId') googlePlaceId: string,
    @Param('photoId', ParseIntPipe) photoId: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.placesService.deletePhoto(googlePlaceId, photoId, user.id, user.role);
  }

  // POST /places/:id/favorite
  @Post(':id/favorite')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lưu hoặc bỏ lưu địa điểm yêu thích (Toggle)' })
  @ApiParam({ name: 'id', description: 'Place Cache ID (số) hoặc Google Place ID (chuỗi)' })
  toggleFavorite(
    @Param('id') placeIdentifier: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.placesService.toggleFavorite(placeIdentifier, user.id);
  }
}

