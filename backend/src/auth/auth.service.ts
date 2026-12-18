import { BadRequestException, HttpException, HttpStatus, Inject, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma.service';
import { APP_CONFIG, AppConfig } from '../common/config';

const OTP_TTL_MS = 5 * 60_000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_PER_HOUR = 5;
const ACCESS_TTL = '15m';
const REFRESH_TTL_MS = 30 * 864e5;

/** Normalises to E.164. A bare 10 digit number is treated as an Indian mobile number. */
export function normalisePhone(raw: string): string {
  const s = raw.replace(/[\s()-]/g, '');
  const p = /^\d{10}$/.test(s) ? '+91' + s : s;
  if (!/^\+[1-9]\d{9,14}$/.test(p)) throw new BadRequestException('Enter a valid mobile number.');
  return p;
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService, @Inject(APP_CONFIG) private cfg: AppConfig) {}

  private hashOtp(phone: string, code: string) {
    return createHmac('sha256', this.cfg.otpPepper).update(phone + ':' + code).digest('hex');
  }

  async requestOtp(rawPhone: string) {
    const phone = normalisePhone(rawPhone);
    const recent = await this.prisma.otpChallenge.count({ where: { phone, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
    if (recent >= OTP_MAX_PER_HOUR) throw new HttpException('Too many codes requested. Try again later.', HttpStatus.TOO_MANY_REQUESTS);

    // No SMS provider is wired in yet. Outside dev mode the request fails closed instead of pretending to send.
    if (!this.cfg.otpDevMode) throw new ServiceUnavailableException('SMS delivery is not configured.');

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.otpChallenge.create({ data: { phone, codeHash: this.hashOtp(phone, code), expiresAt: new Date(Date.now() + OTP_TTL_MS) } });
    // DEV ONLY. This field never appears when OTP_MODE is not dev or NODE_ENV is production.
    return { sent: true, expiresInSeconds: OTP_TTL_MS / 1000, devCode: code, devNote: 'Development mode. No SMS was sent.' };
  }

  async verifyOtp(rawPhone: string, code: string, userAgent = '') {
    const phone = normalisePhone(rawPhone);
    const ch = await this.prisma.otpChallenge.findFirst({ where: { phone, consumedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } });
    if (!ch || ch.attempts >= OTP_MAX_ATTEMPTS) throw new UnauthorizedException('Code is wrong or expired.');
    const ok = (() => {
      const a = Buffer.from(this.hashOtp(phone, code), 'hex');
      const b = Buffer.from(ch.codeHash, 'hex');
      return a.length === b.length && timingSafeEqual(a, b);
    })();
    if (!ok) {
      await this.prisma.otpChallenge.update({ where: { id: ch.id }, data: { attempts: { increment: 1 } } });
      throw new UnauthorizedException('Code is wrong or expired.');
    }
    // Consume exactly once even if two requests race.
    const used = await this.prisma.otpChallenge.updateMany({ where: { id: ch.id, consumedAt: null }, data: { consumedAt: new Date() } });
    if (used.count !== 1) throw new UnauthorizedException('Code is wrong or expired.');

    let user = await this.prisma.user.findUnique({ where: { phone } });
    if (user && user.status !== 'ACTIVE') throw new UnauthorizedException('This account is not active.');
    // New accounts are always Swamis. The role is never taken from the request.
    if (!user) user = await this.prisma.user.create({ data: { phone } });
    return { ...(await this.issue(user.id)), isNew: !user.displayName };
  }

  private async issue(userId: string) {
    const refreshToken = randomBytes(32).toString('base64url');
    await this.prisma.session.create({ data: { userId, tokenHash: sha256(refreshToken), expiresAt: new Date(Date.now() + REFRESH_TTL_MS) } });
    const accessToken = await this.jwt.signAsync({ sub: userId }, { expiresIn: ACCESS_TTL });
    return { accessToken, refreshToken };
  }

  async refresh(token: string) {
    const s = await this.prisma.session.findUnique({ where: { tokenHash: sha256(token) } });
    if (!s) throw new UnauthorizedException();
    if (s.revokedAt) {
      // A used refresh token came back. Treat it as stolen and end every session for this user.
      await this.prisma.session.updateMany({ where: { userId: s.userId, revokedAt: null }, data: { revokedAt: new Date() } });
      throw new UnauthorizedException();
    }
    if (s.expiresAt < new Date()) throw new UnauthorizedException();
    const u = await this.prisma.user.findUnique({ where: { id: s.userId }, select: { status: true } });
    if (!u || u.status !== 'ACTIVE') throw new UnauthorizedException();
    const rev = await this.prisma.session.updateMany({ where: { id: s.id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (rev.count !== 1) throw new UnauthorizedException();
    return this.issue(s.userId);
  }

  async logout(token: string) {
    await this.prisma.session.updateMany({ where: { tokenHash: sha256(token), revokedAt: null }, data: { revokedAt: new Date() } });
    return { ok: true };
  }
}
