import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { UpdateUserProfileDto } from './dto/update-user-profile.dto';
import { UserProfileResponseDto } from './dto/user-profile-response.dto';
import { RecentActivitiesResponseDto } from './dto/recent-activity.dto';
import { TopDestinationResponseDto } from './dto/top-destination.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get the authenticated user profile and activity statistics' })
  @ApiOkResponse({ type: UserProfileResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing, invalid or expired access token' })
  getProfile(@CurrentUser() user: AuthenticatedUser): Promise<UserProfileResponseDto> {
    return this.usersService.getProfile(user.id);
  }

  @Get('me/activities')
  @ApiOperation({ summary: 'Lấy các hoạt động gần đây của tôi (đánh giá, chuyến đi đã tạo)' })
  @ApiOkResponse({ type: RecentActivitiesResponseDto })
  @ApiQuery({ name: 'limit', required: false, example: 5 })
  getMyActivities(@CurrentUser() user: AuthenticatedUser, @Query('limit') limit?: string) {
    const limitNum = limit ? parseInt(limit, 10) : 5;
    return this.usersService.getMyActivities(user.id, limitNum);
  }

  @Get('me/top-destination')
  @ApiOperation({ summary: 'Lấy điểm đến xuất hiện nhiều nhất trong các chuyến đi đã hoàn thành' })
  @ApiOkResponse({ type: TopDestinationResponseDto })
  getTopDestination(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getTopDestination(user.id);
  }

  @Get('me/favorites')
  @ApiOperation({ summary: 'Lấy danh sách các địa điểm yêu thích đã lưu của tôi' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  getMyFavorites(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;
    return this.usersService.getMyFavorites(user.id, pageNum, limitNum);
  }

  @Get('me/reviews')
  @ApiOperation({ summary: 'Lấy danh sách các đánh giá của tôi' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  getMyReviews(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;
    return this.usersService.getMyReviews(user.id, pageNum, limitNum);
  }

  @Patch('me')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update the authenticated user profile' })
  @ApiOkResponse({ type: UserProfileResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing, invalid or expired access token' })
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateUserProfileDto,
  ): Promise<UserProfileResponseDto> {
    return this.usersService.updateProfile(user.id, dto);
  }
}
