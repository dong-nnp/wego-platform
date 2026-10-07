import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { UploadImageQueryDto } from './dto/upload-image-query.dto';
import { UploadImageResponseDto } from './dto/upload-image-response.dto';
import { SafeImageFileInterceptor, SafeMediaFileInterceptor } from './safe-file.interceptor';
import { UploadService } from './upload.service';

@ApiTags('upload')
@ApiBearerAuth()
@Controller('upload')
export class UploadController {
  constructor(private readonly uploadService: UploadService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, ThrottlerGuard)
  @Throttle({ upload: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(SafeImageFileInterceptor)
  @ApiOperation({ summary: 'Upload an authenticated JPEG, PNG or WebP image' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOkResponse({ type: UploadImageResponseDto })
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: UploadImageQueryDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<UploadImageResponseDto> {
    return this.uploadService.uploadImage(user.id, query.purpose, file);
  }

  @Post('media')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, ThrottlerGuard)
  @Throttle({ upload: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(SafeMediaFileInterceptor)
  @ApiOperation({ summary: 'Upload an authenticated image or video (max 50MB, max 60s video)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOkResponse({ type: UploadImageResponseDto })
  uploadMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: UploadImageQueryDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<UploadImageResponseDto> {
    return this.uploadService.uploadMedia(user.id, query.purpose, file);
  }
}
