import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiParam,
  ApiBearerAuth,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiForbiddenResponse,
  ApiBadRequestResponse,
} from '@nestjs/swagger';
import { TripsService } from './trips.service';
import {
  CreateTripInviteDto,
  TripInviteResponseDto,
  TripPreviewDto,
  TripMemberResponseDto,
} from './dto/trip-invite.dto';
import {
  GetMyTripsQueryDto,
  UpdateTripDto,
  TripSummaryResponseDto,
} from './dto/trip-crud.dto';
import { CreateTripDayDto } from './dto/trip-day.dto';
import { CreateExpenseDto, UpdateExpenseDto } from './dto/trip-expense.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';

@ApiTags('trips')
@Controller('trips')
export class TripsController {
  constructor(private readonly tripsService: TripsService) {}

  // ─── PUBLIC INVITE ROUTES ────────────────────────────────────────────────

  @Get('invites/:token')
  @ApiOperation({
    summary: 'Xem trước thông tin chuyến đi qua link mời (Công khai)',
    description:
      'API public không yêu cầu đăng nhập. Trả về thông tin tóm tắt chuyến đi để người được mời xem trước khi quyết định tham gia.',
  })
  @ApiParam({
    name: 'token',
    description: 'Mã token bí mật từ link mời hoặc QR code',
    example: 'd83c21a4-921d-4034-a212-f4705a6bb9a2',
  })
  @ApiOkResponse({ description: 'Thông tin xem trước của chuyến đi', type: TripPreviewDto })
  @ApiNotFoundResponse({ description: 'Link mời không tồn tại hoặc không hợp lệ' })
  @ApiBadRequestResponse({ description: 'Link mời đã hết hạn hoặc chuyến đi đã bị hủy' })
  previewInvite(@Param('token') token: string) {
    return this.tripsService.previewInvite(token);
  }

  @Post('invites/:token/accept')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Chấp nhận lời mời tham gia chuyến đi',
    description:
      'Người dùng sau khi đăng nhập gọi API này để chính thức gia nhập trip và có quyền xem/đóng góp vào lịch trình.',
  })
  @ApiParam({
    name: 'token',
    description: 'Mã token bí mật từ link mời hoặc QR code',
    example: 'd83c21a4-921d-4034-a212-f4705a6bb9a2',
  })
  @ApiOkResponse({ description: 'Tham gia thành công hoặc đã là thành viên' })
  @ApiNotFoundResponse({ description: 'Link mời không tồn tại' })
  @ApiBadRequestResponse({
    description: 'Link mời đã hết hạn, chuyến đi bị hủy hoặc người dùng là chủ sở hữu',
  })
  acceptInvite(
    @Param('token') token: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tripsService.acceptInvite(token, user.id);
  }

  // ─── TRIP INVITE MANAGEMENT (OWNER ONLY) ─────────────────────────────────

  @Post(':tripId/invites')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Tạo link mời và QR Code cho chuyến đi (Chỉ chủ chuyến đi)',
    description:
      'Tạo mã token bí mật mới có thời hạn (mặc định 7 ngày), trả về cả inviteUrl và ảnh QR code base64.',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  @ApiCreatedResponse({ description: 'Tạo lời mời thành công', type: TripInviteResponseDto })
  @ApiForbiddenResponse({ description: 'Chỉ chủ chuyến đi mới có quyền tạo lời mời' })
  @ApiNotFoundResponse({ description: 'Chuyến đi không tồn tại' })
  createInvite(
    @Param('tripId', ParseIntPipe) tripId: number,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto?: CreateTripInviteDto,
  ) {
    return this.tripsService.createInvite(tripId, user.id, dto);
  }

  @Get(':tripId/invites')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lấy danh sách các link mời đang còn hiệu lực (Chỉ chủ chuyến đi)',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  @ApiOkResponse({
    description: 'Danh sách các link mời đang active kèm QR code',
    type: [TripInviteResponseDto],
  })
  @ApiForbiddenResponse({ description: 'Chỉ chủ chuyến đi mới có quyền xem' })
  @ApiNotFoundResponse({ description: 'Chuyến đi không tồn tại' })
  getActiveInvites(
    @Param('tripId', ParseIntPipe) tripId: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tripsService.getActiveInvites(tripId, user.id);
  }

  @Delete(':tripId/invites/:inviteId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Thu hồi / hủy kích hoạt một link mời (Chỉ chủ chuyến đi)',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  @ApiParam({ name: 'inviteId', description: 'ID của lời mời cần thu hồi', example: 1 })
  @ApiOkResponse({ description: 'Đã thu hồi link mời thành công' })
  @ApiForbiddenResponse({ description: 'Chỉ chủ chuyến đi mới có quyền thu hồi lời mời' })
  @ApiNotFoundResponse({ description: 'Lời mời không tồn tại' })
  revokeInvite(
    @Param('tripId', ParseIntPipe) tripId: number,
    @Param('inviteId', ParseIntPipe) inviteId: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tripsService.revokeInvite(tripId, inviteId, user.id);
  }

  // ─── TRIP MEMBERS MANAGEMENT ────────────────────────────────────────────

  @Get(':tripId/members')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lấy danh sách tất cả thành viên trong chuyến đi (Chủ trip + thành viên)',
    description: 'Yêu cầu người gọi phải là chủ trip hoặc thành viên đang hoạt động.',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  @ApiOkResponse({
    description: 'Danh sách thành viên kèm vai trò OWNER/MEMBER',
    type: [TripMemberResponseDto],
  })
  @ApiForbiddenResponse({ description: 'Bạn không phải thành viên của chuyến đi này' })
  @ApiNotFoundResponse({ description: 'Chuyến đi không tồn tại' })
  getMembers(
    @Param('tripId', ParseIntPipe) tripId: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tripsService.getMembers(tripId, user.id);
  }

  @Delete(':tripId/members/:memberId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Xóa thành viên khỏi chuyến đi (Chỉ chủ chuyến đi)',
    description: 'Xóa một thành viên (memberId có thể là TripMember ID hoặc User ID). Không thể tự xóa chủ trip.',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  @ApiParam({ name: 'memberId', description: 'ID bản ghi thành viên hoặc User ID', example: 5 })
  @ApiOkResponse({ description: 'Đã xóa thành viên khỏi chuyến đi thành công' })
  @ApiForbiddenResponse({ description: 'Chỉ chủ chuyến đi mới có quyền xóa thành viên' })
  @ApiBadRequestResponse({ description: 'Không thể tự xóa chính mình' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy thành viên trong chuyến đi' })
  removeMember(
    @Param('tripId', ParseIntPipe) tripId: number,
    @Param('memberId', ParseIntPipe) memberId: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tripsService.removeMember(tripId, memberId, user.id);
  }

  @Post(':tripId/leave')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Thành viên tự rời khỏi chuyến đi',
    description: 'Thành viên tự rời trip. Chủ chuyến đi không thể tự rời qua API này.',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  @ApiOkResponse({ description: 'Đã rời khỏi chuyến đi thành công' })
  @ApiForbiddenResponse({ description: 'Chủ chuyến đi không thể tự rời' })
  @ApiNotFoundResponse({ description: 'Bạn không phải thành viên hoạt động của chuyến đi này' })
  leaveTrip(
    @Param('tripId', ParseIntPipe) tripId: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tripsService.leaveTrip(tripId, user.id);
  }

  // ─── CORE TRIP LIFECYCLE (CRUD) ──────────────────────────────────────────

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lấy danh sách chuyến đi của tôi (Owner hoặc Member)',
    description:
      'Hỗ trợ lọc theo trạng thái (DRAFT/PLANNING/CONFIRMED/COMPLETED/CANCELLED), vai trò (ALL/OWNER/MEMBER) và phân trang. Tối ưu N+1 query với _count.',
  })
  @ApiOkResponse({
    description: 'Danh sách các chuyến đi kèm thông tin tổng quan, số lượng thành viên, địa điểm và ảnh bìa',
    type: TripSummaryResponseDto,
  })
  getMyTrips(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: GetMyTripsQueryDto,
  ) {
    return this.tripsService.getMyTrips(user.id, query);
  }

  @Patch(':tripId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Cập nhật thông tin cơ bản chuyến đi (Chỉ chủ chuyến đi)',
    description:
      'Cho phép đổi tên, mô tả, ngày bắt đầu/kết thúc, số người, ngân sách, visibility, trạng thái.',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  @ApiOkResponse({ description: 'Cập nhật thông tin chuyến đi thành công' })
  @ApiForbiddenResponse({ description: 'Chỉ chủ chuyến đi mới có quyền cập nhật' })
  @ApiBadRequestResponse({ description: 'Dữ liệu không hợp lệ hoặc ngày kết thúc trước ngày bắt đầu' })
  @ApiNotFoundResponse({ description: 'Chuyến đi không tồn tại' })
  updateTrip(
    @Param('tripId', ParseIntPipe) tripId: number,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateTripDto,
  ) {
    return this.tripsService.updateTrip(tripId, user.id, dto);
  }

  @Patch(':tripId/complete')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Đánh dấu chuyến đi đã hoàn thành (Chỉ chủ chuyến đi)',
    description: 'Chuyển trạng thái chuyến đi sang COMPLETED để sẵn sàng chia sẻ lên cộng đồng.',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  @ApiOkResponse({ description: 'Đã hoàn thành chuyến đi thành công' })
  @ApiForbiddenResponse({ description: 'Chỉ chủ chuyến đi mới có quyền hoàn thành chuyến đi' })
  @ApiBadRequestResponse({ description: 'Không thể hoàn thành chuyến đi đã bị hủy' })
  @ApiNotFoundResponse({ description: 'Chuyến đi không tồn tại' })
  completeTrip(
    @Param('tripId', ParseIntPipe) tripId: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tripsService.completeTrip(tripId, user.id);
  }

  @Delete(':tripId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Xóa vĩnh viễn chuyến đi (Chỉ chủ chuyến đi)',
    description:
      'Xóa toàn bộ các dữ liệu liên đới (Tin nhắn AI, Hội thoại AI, Places, Days, Suggestions, Invites, Members) trong một transaction an toàn.',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  @ApiOkResponse({ description: 'Đã xóa chuyến đi thành công' })
  @ApiForbiddenResponse({ description: 'Chỉ chủ chuyến đi mới có quyền xóa' })
  @ApiNotFoundResponse({ description: 'Chuyến đi không tồn tại' })
  deleteTrip(
    @Param('tripId', ParseIntPipe) tripId: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tripsService.deleteTrip(tripId, user.id);
  }

  // ─── TRIP DAYS MANAGEMENT (OWNER ONLY) ───────────────────────────────────

  @Post(':tripId/days')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Thêm một ngày mới vào cuối lịch trình (Chỉ chủ chuyến đi)',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  @ApiOkResponse({ description: 'Thêm ngày mới thành công' })
  @ApiForbiddenResponse({ description: 'Chỉ chủ chuyến đi mới có quyền thêm ngày' })
  @ApiBadRequestResponse({ description: 'Chuyến đi đã hoàn thành hoặc đã bị hủy' })
  addDay(
    @Param('tripId', ParseIntPipe) tripId: number,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto?: CreateTripDayDto,
  ) {
    return this.tripsService.addDay(tripId, user.id, dto);
  }

  @Delete(':tripId/days/:dayId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Xóa một ngày khỏi lịch trình và tự động dồn các ngày phía sau lên (Chỉ chủ chuyến đi)',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  @ApiParam({ name: 'dayId', description: 'ID ngày cần xóa', example: 2 })
  @ApiOkResponse({ description: 'Đã xóa ngày thành công' })
  @ApiForbiddenResponse({ description: 'Chỉ chủ chuyến đi mới có quyền xóa ngày' })
  @ApiBadRequestResponse({ description: 'Chuyến đi phải có ít nhất 1 ngày lịch trình' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy ngày này trong chuyến đi' })
  deleteDay(
    @Param('tripId', ParseIntPipe) tripId: number,
    @Param('dayId', ParseIntPipe) dayId: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tripsService.deleteDay(tripId, dayId, user.id);
  }

  // ─── EXPENSE ENDPOINTS (Chi tiêu thực tế) ──────────────────────────────────

  @Get(':tripId/expenses')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lấy danh sách các khoản chi thực tế và thống kê chi tiêu của chuyến đi',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  getExpenses(
    @Param('tripId', ParseIntPipe) tripId: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tripsService.getExpenses(tripId, user.id);
  }

  @Post(':tripId/expenses')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Ghi nhận một khoản chi tiêu thực tế mới cho chuyến đi',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  createExpense(
    @Param('tripId', ParseIntPipe) tripId: number,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateExpenseDto,
  ) {
    return this.tripsService.createExpense(tripId, user.id, dto);
  }

  @Patch(':tripId/expenses/:expenseId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Cập nhật một khoản chi tiêu thực tế',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  @ApiParam({ name: 'expenseId', description: 'ID khoản chi', example: 1 })
  updateExpense(
    @Param('tripId', ParseIntPipe) tripId: number,
    @Param('expenseId', ParseIntPipe) expenseId: number,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateExpenseDto,
  ) {
    return this.tripsService.updateExpense(tripId, expenseId, user.id, dto);
  }

  @Delete(':tripId/expenses/:expenseId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Xóa một khoản chi tiêu thực tế',
  })
  @ApiParam({ name: 'tripId', description: 'ID chuyến đi', example: 10 })
  @ApiParam({ name: 'expenseId', description: 'ID khoản chi', example: 1 })
  deleteExpense(
    @Param('tripId', ParseIntPipe) tripId: number,
    @Param('expenseId', ParseIntPipe) expenseId: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tripsService.deleteExpense(tripId, expenseId, user.id);
  }
}



