import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { PrismaService } from '../prisma.service';
import { AuthUser, CurrentUser } from '../common/auth';
import { fromDate } from '../common/dates';

// There is deliberately no role, phone or status field here. With forbidNonWhitelisted, sending one is a 400.
class UpdateMeDto {
  @IsOptional() @IsString() @MaxLength(80) displayName?: string;
  @IsOptional() @IsIn(['te', 'en', 'ta', 'kn', 'ml', 'hi']) language?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  /** A city from /v1/places/cities. Sets city to its name. null clears it; typing a city without one also clears it. */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() placeId?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(60) priorDeekshas?: number;
}

@Controller('me')
export class MeController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async me(@CurrentUser() cu: AuthUser) {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: cu.id },
      include: { guruProfile: true, guruApplication: true },
    });
    const g = u.guruProfile;
    const a = u.guruApplication;
    return {
      id: u.id,
      phone: u.phone,
      role: u.role,
      displayName: u.displayName,
      language: u.language,
      city: u.city,
      placeId: u.placeId,
      priorDeekshas: u.priorDeekshas,
      guru: g && {
        code: g.code,
        active: g.active,
        intro: g.intro,
        location: g.location,
        placeSet: g.lat != null || u.placeId != null, // a Guruswami without their own place is found by their profile city
        pilgrimageCount: g.pilgrimageCount,
        firstPilgrimYear: g.firstPilgrimYear,
        showPilgrimages: g.showPilgrimages,
        showMemberCount: g.showMemberCount,
        appearInNearby: g.appearInNearby,
        autoApprove: g.autoApprove,
        notify: { pooja: g.notifyPooja, niyamam: g.notifyNiyamam, deeksha: g.notifyDeeksha, request: g.notifyRequest },
      },
      application: a && { id: a.id, status: a.status, submittedAt: a.submittedAt, decisionNote: a.status === 'APPROVED' ? '' : a.decisionNote, reviewedAt: a.reviewedAt },
    };
  }

  @Patch()
  async update(@CurrentUser() cu: AuthUser, @Body() b: UpdateMeDto) {
    const { placeId, ...data } = b;
    let place: { placeId: string | null; city?: string } | undefined;
    if (placeId) {
      const p = await this.prisma.place.findUnique({ where: { id: placeId } });
      if (!p) throw new NotFoundException('We could not find that city. Search again.');
      place = { placeId: p.id, city: p.name };
    } else if (placeId === null || b.city !== undefined) {
      // A city typed by hand, or cleared, has no map point.
      place = { placeId: null };
    }
    const u = await this.prisma.user.update({ where: { id: cu.id }, data: { ...data, ...place }, select: { displayName: true, language: true, city: true, placeId: true, priorDeekshas: true } });
    return u;
  }

  /** Deletes the account and everything that cascades from it. */
  @Delete() @HttpCode(200)
  async remove(@CurrentUser() cu: AuthUser) {
    if (cu.role === 'ADMIN') return { ok: false, error: 'Admin accounts are removed by another administrator.' };
    await this.prisma.user.delete({ where: { id: cu.id } });
    return { ok: true, deletedAt: fromDate(new Date()) };
  }

  // ---------- notifications (every role) ----------

  /** This person's notifications, newest first. */
  @Get('notifications')
  async notifications(@CurrentUser() cu: AuthUser, @Query('limit') limit?: string) {
    const take = Math.min(Math.max(parseInt(limit ?? '50', 10) || 50, 1), 100);
    const rows = await this.prisma.notification.findMany({ where: { recipientId: cu.id }, orderBy: { createdAt: 'desc' }, take });
    return rows.map((n) => ({ id: n.id, type: n.type, text: n.text, createdAt: n.createdAt, read: !!n.readAt }));
  }

  /** How many are unread, for the badge on the bell. */
  @Get('notifications/unread')
  async unread(@CurrentUser() cu: AuthUser) {
    return { count: await this.prisma.notification.count({ where: { recipientId: cu.id, readAt: null } }) };
  }

  /** Marks every notification read. */
  @Post('notifications/read') @HttpCode(200)
  async readAll(@CurrentUser() cu: AuthUser) {
    const r = await this.prisma.notification.updateMany({ where: { recipientId: cu.id, readAt: null }, data: { readAt: new Date() } });
    return { marked: r.count };
  }

  /** Marks one notification read, when it is opened. Only the person's own; reading it again changes nothing. */
  @Post('notifications/:id/read') @HttpCode(200)
  async readOne(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.prisma.notification.updateMany({ where: { id, recipientId: cu.id, readAt: null }, data: { readAt: new Date() } });
    return { id, marked: r.count };
  }

  /** Clears all of this person's notifications. */
  @Delete('notifications') @HttpCode(200)
  async clearAll(@CurrentUser() cu: AuthUser) {
    const r = await this.prisma.notification.deleteMany({ where: { recipientId: cu.id } });
    return { cleared: r.count };
  }
}
