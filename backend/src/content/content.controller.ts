import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, Inject, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query, BadRequestException } from '@nestjs/common';
import { IsIn } from 'class-validator';
import { PrismaService } from '../prisma.service';
import { AuthUser, CurrentUser } from '../common/auth';
import { APP_CONFIG, AppConfig } from '../common/config';
import { fromDate, isDay, todayIST, toDate } from '../common/dates';
import { ContentService, publicItem } from './content.service';

class EngageDto {
  @IsIn(['LISTEN', 'READ', 'SHARE']) kind: 'LISTEN' | 'READ' | 'SHARE';
}

@Controller()
export class ContentController {
  constructor(private prisma: PrismaService, private content: ContentService, @Inject(APP_CONFIG) private cfg: AppConfig) {}

  /** Today's Saranam and the daily sections. Every role sees the same content. */
  @Get('content/today')
  async today(@CurrentUser() cu: AuthUser, @Query('date') date?: string) {
    let day = todayIST();
    if (date) {
      if (!this.cfg.allowDemoDate && cu.role !== 'ADMIN') throw new ForbiddenException('Choosing a date is available to administrators only.');
      if (!isDay(date)) throw new BadRequestException('Please enter a valid date.');
      day = date;
    }
    const { festival, picks } = await this.content.pickAll(day);
    const items = Object.fromEntries(Object.entries(picks).map(([k, v]) => [k, v ? publicItem(v) : null]));
    const favs = await this.prisma.favourite.findMany({ where: { userId: cu.id, contentId: { in: Object.values(picks).filter(Boolean).map((p) => p!.id) } }, select: { contentId: true } });
    return { date: day, festival, items, favourites: favs.map((f) => f.contentId) };
  }

  /** The next dates in the Sabarimala Ayyappa temple calendar, from today in India. Every role sees the same list. */
  @Get('calendar/upcoming')
  async upcoming(@Query('limit') limit?: string) {
    const take = Math.min(Math.max(parseInt(limit ?? '3', 10) || 3, 1), 10);
    const rows = await this.prisma.festival.findMany({ where: { day: { gte: toDate(todayIST()) } }, orderBy: { day: 'asc' }, take });
    return rows.map((f) => ({ day: fromDate(f.day), name: f.name, nameTe: f.nameTe }));
  }

  /**
   * Counts a listen, read or share as one more in a daily total for the item. There is no user id in the count,
   * so nothing can rank people or show who did what.
   */
  @Post('content/:id/engage') @HttpCode(200)
  async engage(@Param('id', ParseUUIDPipe) id: string, @Body() b: EngageDto) {
    await this.bump(id, b.kind);
    return { ok: true };
  }

  private async bump(contentId: string, kind: 'LISTEN' | 'READ' | 'SAVE' | 'SHARE') {
    const c = await this.prisma.contentItem.findFirst({ where: { id: contentId, status: 'APPROVED' }, select: { id: true } });
    if (!c) throw new NotFoundException('This is no longer available.');
    const day = toDate(todayIST());
    await this.prisma.contentEngagementDaily.upsert({ where: { contentId_kind_day: { contentId, kind, day } }, create: { contentId, kind, day, count: 1 }, update: { count: { increment: 1 } } });
  }

  @Get('favourites')
  async favourites(@CurrentUser() cu: AuthUser) {
    const rows = await this.prisma.favourite.findMany({ where: { userId: cu.id, content: { status: 'APPROVED' } }, orderBy: { createdAt: 'desc' }, include: { content: true } });
    return rows.map((f) => publicItem(f.content));
  }

  @Put('favourites/:id')
  async fav(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.prisma.favourite.createMany({ data: [{ userId: cu.id, contentId: id }], skipDuplicates: true }).catch(() => {
      throw new NotFoundException('This is no longer available.');
    });
    if (r.count === 1) await this.bump(id, 'SAVE');
    return { id, saved: true };
  }

  @Delete('favourites/:id') @HttpCode(200)
  async unfav(@CurrentUser() cu: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.prisma.favourite.deleteMany({ where: { userId: cu.id, contentId: id } });
    return { id, saved: false };
  }
}
