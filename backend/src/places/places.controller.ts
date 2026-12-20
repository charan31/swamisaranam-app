import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PlacesService } from './places.service';

// Groups the searches and the final pick of one city search, for Google's billing. Made by the app.
const SESSION = /^[\w-]{8,64}$/;

class ResolveDto {
  @IsString() @MaxLength(320) id: string;
  @IsOptional() @Matches(SESSION) session?: string;
}

@Controller('places/cities')
export class PlacesController {
  constructor(private places: PlacesService) {}

  /** City suggestions as the person types. */
  @Get() @Throttle({ default: { limit: 60, ttl: 60_000 } })
  suggest(@Query('q') q = '', @Query('session') session = '') {
    return this.places.suggest(q.slice(0, 80), SESSION.test(session) ? session : '');
  }

  /** The picked suggestion as a stored place, to save on the profile. */
  @Post('resolve') @HttpCode(200) @Throttle({ default: { limit: 20, ttl: 60_000 } })
  resolve(@Body() b: ResolveDto) {
    return this.places.resolve(b.id, b.session ?? '');
  }
}
