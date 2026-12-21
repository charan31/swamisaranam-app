import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdminController } from './admin/admin.controller';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { AuthGuard, Public } from './common/auth';
import { APP_CONFIG, loadConfig } from './common/config';
import { NotifyService } from './common/notify.service';
import { CommunityController } from './community/community.controller';
import { ContentController } from './content/content.controller';
import { ContentService } from './content/content.service';
import { DeekshaController } from './deeksha/deeksha.controller';
import { GuruController } from './guru/guru.controller';
import { MeController } from './me/me.controller';
import { PlacesController } from './places/places.controller';
import { PlacesService } from './places/places.service';
import { PrismaService } from './prisma.service';

@Controller('health')
class HealthController {
  constructor(private prisma: PrismaService) {}
  @Public() @Get()
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { ok: true };
  }
}

const config = loadConfig();

@Module({
  imports: [
    JwtModule.register({ global: true, secret: config.jwtSecret }),
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: config.throttleLimit }], skipIf: () => process.env.THROTTLE_OFF === 'true' }),
  ],
  controllers: [HealthController, AuthController, MeController, DeekshaController, GuruController, CommunityController, ContentController, AdminController, PlacesController],
  providers: [
    PrismaService, AuthService, NotifyService, ContentService, PlacesService,
    { provide: APP_CONFIG, useValue: config },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
