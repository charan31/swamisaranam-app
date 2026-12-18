import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsString, Length, MaxLength } from 'class-validator';
import { Public } from '../common/auth';
import { AuthService } from './auth.service';

class OtpRequestDto {
  @IsString() @MaxLength(20) phone: string;
}
class OtpVerifyDto {
  @IsString() @MaxLength(20) phone: string;
  @IsString() @Length(6, 6) code: string;
}
class TokenDto {
  @IsString() @MaxLength(200) refreshToken: string;
}

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  @Public() @Post('otp/request') @HttpCode(200) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  request(@Body() b: OtpRequestDto) {
    return this.auth.requestOtp(b.phone);
  }

  @Public() @Post('otp/verify') @HttpCode(200) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  verify(@Body() b: OtpVerifyDto, @Req() req: any) {
    return this.auth.verifyOtp(b.phone, b.code, req.headers['user-agent']);
  }

  @Public() @Post('refresh') @HttpCode(200) @Throttle({ default: { limit: 30, ttl: 60_000 } })
  refresh(@Body() b: TokenDto) {
    return this.auth.refresh(b.refreshToken);
  }

  @Public() @Post('logout') @HttpCode(200)
  logout(@Body() b: TokenDto) {
    return this.auth.logout(b.refreshToken);
  }
}
