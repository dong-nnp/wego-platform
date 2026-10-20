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
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import axios from 'axios';
import {
  ApiTags,
  ApiOperation,
  ApiQuery,
  ApiParam,
  ApiConsumes,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role } from '@prisma/client';
import { PlacesService, SeedPlaceItem } from './places.service';
import { SearchPlacesDto } from './dto/places.dto';
import { DiscoveryService } from './discovery.service';
import { GetDiscoveryPlacesQueryDto } from './dto/discovery.dto';
import { GetExperiencesQueryDto } from './dto/experience.dto';
import { ExperienceService } from './experience.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { ContentModerationService } from '../admin/content-moderation.service';
import { DeletePlacePhotoDto } from '../admin/dto/content-moderation.dto';
import { AdminPlacesService } from '../admin/admin-places.service';
import { CreateClosureReportDto, RefreshPlaceDto } from '../admin/dto/admin-place.dto';

@ApiTags('places')
@Controller('places')
export class PlacesController {
  constructor(
    private readonly placesService: PlacesService,
    private readonly cloudinaryService: CloudinaryService,
    private readonly discoveryService: DiscoveryService,
    private readonly experienceService: ExperienceService,
    private readonly contentModerationService: ContentModerationService,
    private readonly adminPlacesService: AdminPlacesService,
  ) {}

  // GET /places/discovery
  @Get('discovery')
  @ApiOperation({ summary: 'Lấy danh sách điểm đến đang được quan tâm (AI + Web Trends)' })
  getDiscovery(@Query() dto: GetDiscoveryPlacesQueryDto) {
    return this.discoveryService.getDiscoveryPlaces(dto);
  }

  // POST /places/discovery/refresh
  @Post('discovery/refresh')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Kích hoạt làm mới danh sách điểm đến xu hướng thủ công (Admin)' })
  triggerDiscoveryRefresh() {
    return this.discoveryService.triggerRefresh();
  }

  // GET /places/experiences
  @Get('experiences')
  @ApiOperation({
    summary:
      'Lấy danh sách hoạt động trải nghiệm "Ăn gì, chơi đâu?" (Workshop, Photobooth, Cooking...)',
  })
  getExperiences(@Query() dto: GetExperiencesQueryDto) {
    return this.experienceService.getExperiences(dto);
  }

  // POST /places/experiences/refresh
  @Post('experiences/refresh')
  @ApiOperation({ summary: 'Kích hoạt làm mới danh sách trải nghiệm "Ăn gì, chơi đâu?" thủ công' })
  triggerExperienceRefresh() {
    return this.experienceService.triggerRefresh();
  }

  // GET /places/search?q=cafe+hanoi&limit=10
  @Get('search')
  @ApiOperation({ summary: 'Tìm kiếm địa điểm' })
  search(@Query() dto: SearchPlacesDto) {
    return this.placesService.search(dto);
  }

  // GET /places/photo-proxy?url=...
  @Get('photo-proxy')
  @ApiOperation({ summary: 'Proxy ảnh tránh bị lỗi 403 Forbidden trên ứng dụng di động' })
  @ApiQuery({ name: 'url', required: true, description: 'URL ảnh cần proxy' })
  async proxyPhoto(@Query('url') photoUrl: string, @Res() res: Response) {
    if (!photoUrl) {
      throw new BadRequestException('Missing photo url');
    }
    try {
      const parsed = new URL(photoUrl);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new BadRequestException('Invalid url protocol');
      }
    } catch {
      throw new BadRequestException('Invalid photo url');
    }

    try {
      const response = await axios.get(photoUrl, {
        responseType: 'stream',
        headers: {
          'User-Agent': 'WeGo/1.0 (wego-platform; contact: dev@wego.vn)',
          Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        },
        timeout: 10000,
      });

      const contentType = String(response.headers['content-type'] || 'image/jpeg');
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      response.data.pipe(res);
    } catch {
      throw new BadRequestException('Could not fetch photo from source');
    }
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
  @ApiQuery({
    name: 'dryRun',
    required: false,
    example: 'true',
    description: 'true = chỉ liệt kê, false = xóa thật',
  })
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
  async forceRefresh(
    @Param('googlePlaceId') googlePlaceId: string,
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: RefreshPlaceDto,
  ) {
    const before = await this.adminPlacesService.captureRefreshSnapshot(googlePlaceId);
    const result = await this.placesService.forceRefresh(googlePlaceId);
    await this.adminPlacesService.recordForceRefresh(admin, dto.reason, before);
    return result;
  }

  @Post(':googlePlaceId/closure-reports')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Report a place as temporarily or permanently closed' })
  createClosureReport(
    @Param('googlePlaceId') googlePlaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateClosureReportDto,
  ): ReturnType<AdminPlacesService['createClosureReport']> {
    return this.adminPlacesService.createClosureReport(user.id, googlePlaceId, dto);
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
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Chi tiết địa điểm + ảnh + review summary' })
  @ApiParam({ name: 'googlePlaceId', example: 'ChIJlclXM5WrNTERDqL5tGu_ugE' })
  getDetail(
    @Param('googlePlaceId') googlePlaceId: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.placesService.getByGooglePlaceId(googlePlaceId, user?.id);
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
    )
    file: Express.Multer.File,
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
    @Body() dto?: DeletePlacePhotoDto,
  ) {
    return this.contentModerationService.deletePlacePhoto(user, googlePlaceId, photoId, dto);
  }

  // POST /places/:id/favorite
  @Post(':id/favorite')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lưu hoặc bỏ lưu địa điểm yêu thích (Toggle)' })
  @ApiParam({ name: 'id', description: 'Place Cache ID (số) hoặc Google Place ID (chuỗi)' })
  toggleFavorite(@Param('id') placeIdentifier: string, @CurrentUser() user: AuthenticatedUser) {
    return this.placesService.toggleFavorite(placeIdentifier, user.id);
  }
}
