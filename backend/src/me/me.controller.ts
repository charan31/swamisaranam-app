import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Patch } from '@nestjs/common';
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
        placeSet: g.lat != null,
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
}
