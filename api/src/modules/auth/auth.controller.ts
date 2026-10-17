import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthService } from './auth.service';
import { AuthResponseDto } from './dto/auth-response.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { GoogleCallbackQueryDto } from './dto/google-callback-query.dto';
import { GoogleLinkCallbackQueryDto } from './dto/google-link-callback-query.dto';
import { GoogleLinkResponseDto } from './dto/google-link-response.dto';
import { GoogleLinkStartResponseDto } from './dto/google-link-start-response.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { LoginResponseDto } from './dto/login-response.dto';
import { LoginDto } from './dto/login.dto';
import { MessageResponseDto } from './dto/message-response.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { TokenPairResponseDto } from './dto/token-pair-response.dto';
import { VerifyOtpResponseDto } from './dto/verify-otp-response.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { PasswordResetService } from './password-reset.service';
import type { AuthenticatedUser } from './types/jwt-payload.type';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordResetService: PasswordResetService,
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new account with email + password' })
  @ApiCreatedResponse({ description: 'Registration successful', type: AuthResponseDto })
  @ApiConflictResponse({ description: 'Email is already in use' })
  async register(@Body() dto: RegisterDto): Promise<AuthResponseDto> {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with email + password, issuing an access + refresh token' })
  @ApiOkResponse({ description: 'Login successful', type: AuthResponseDto })
  @ApiUnauthorizedResponse({ description: 'Invalid email or password' })
  @ApiForbiddenResponse({ description: 'Account is banned or deleted' })
  async login(@Body() dto: LoginDto): Promise<AuthResponseDto> {
    return this.authService.login(dto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Exchange a refresh token for a new access + refresh token pair' })
  @ApiOkResponse({ description: 'Refresh successful', type: TokenPairResponseDto })
  @ApiUnauthorizedResponse({ description: 'Invalid, revoked or expired refresh token' })
  @ApiForbiddenResponse({ description: 'Account is banned or deleted' })
  async refresh(@Body() dto: RefreshTokenDto): Promise<TokenPairResponseDto> {
    return this.authService.refresh(dto);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send a password-reset OTP to the account email' })
  @ApiOkResponse({
    description: 'Generic response whether or not the account exists',
    type: MessageResponseDto,
  })
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<MessageResponseDto> {
    return this.passwordResetService.forgotPassword(dto);
  }

  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify a password-reset OTP and issue a short-lived reset token' })
  @ApiOkResponse({ type: VerifyOtpResponseDto })
  @ApiUnauthorizedResponse({ description: 'OTP is invalid, expired or exhausted' })
  async verifyOtp(@Body() dto: VerifyOtpDto): Promise<VerifyOtpResponseDto> {
    return this.passwordResetService.verifyOtp(dto);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set a new password using a verified reset token' })
  @ApiOkResponse({ type: MessageResponseDto })
  @ApiUnauthorizedResponse({ description: 'Reset token is invalid, expired or already used' })
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<MessageResponseDto> {
    return this.passwordResetService.resetPassword(dto);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Change the current account password and invalidate all existing sessions',
    description: 'Requires the current password. Log in again after a successful change.',
  })
  @ApiOkResponse({ type: MessageResponseDto })
  @ApiBadRequestResponse({
    description: 'Invalid input, unchanged password, or account has no password (Google-only)',
  })
  @ApiUnauthorizedResponse({ description: 'Invalid session or incorrect current password' })
  @ApiForbiddenResponse({ description: 'Account is banned or deleted' })
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ): Promise<MessageResponseDto> {
    return this.authService.changePassword(user.id, dto);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke a refresh token, ending that session' })
  @ApiNoContentResponse({ description: 'Logout successful' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RefreshTokenDto,
  ): Promise<void> {
    await this.authService.logout(user.id, dto);
  }

  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login/register with a Google idToken (mobile/native Sign-In)' })
  @ApiOkResponse({ description: 'Login successful', type: LoginResponseDto })
  @ApiUnauthorizedResponse({ description: 'Invalid or unverified Google credential' })
  @ApiConflictResponse({ description: 'Email already registered — log in and link instead' })
  async loginWithGoogle(@Body() dto: GoogleLoginDto): Promise<LoginResponseDto> {
    return this.authService.loginWithGoogle(dto);
  }

  @Get('google/callback')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Web login/register — target of the Google OAuth redirect' })
  @ApiOkResponse({ description: 'Login successful', type: LoginResponseDto })
  @ApiUnauthorizedResponse({ description: 'Invalid or unverified Google credential' })
  @ApiConflictResponse({ description: 'Email already registered — log in and link instead' })
  async googleCallback(@Query() query: GoogleCallbackQueryDto): Promise<LoginResponseDto> {
    return this.authService.handleGoogleCallback(query);
  }

  @Post('google/link-account/start')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get the Google consent URL to link Google to the current account' })
  @ApiOkResponse({ type: GoogleLinkStartResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  async startGoogleLink(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<GoogleLinkStartResponseDto> {
    return this.authService.startGoogleLink(user.id);
  }

  @Get('google/link-account/callback')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Target of the Google OAuth redirect for linking an account' })
  @ApiOkResponse({ type: GoogleLinkResponseDto })
  @ApiUnauthorizedResponse({ description: 'Invalid/expired link request or Google credential' })
  @ApiConflictResponse({ description: 'That Google account is already linked to another user' })
  async googleLinkCallback(
    @Query() query: GoogleLinkCallbackQueryDto,
  ): Promise<GoogleLinkResponseDto> {
    return this.authService.linkGoogleAccount(query);
  }
}
