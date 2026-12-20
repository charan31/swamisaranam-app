import { BadRequestException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { APP_CONFIG, AppConfig } from '../common/config';

/** One city suggestion. id is a Place id, or "g:" and a Google place id that resolve() turns into a Place. */
export type CitySuggestion = { id: string; name: string; detail: string };
export type CityPlace = { id: string; name: string; state: string };

const GOOGLE = 'https://places.googleapis.com/v1';
const G = 'g:';

/**
 * City search. With a Google Maps key it uses Places API (New) Autocomplete for cities, towns, villages and areas
 * inside a city, in India; the place a person picks is looked up once with Place Details and stored in Place, so its map point is known from then on.
 * Without a key, or if Google fails, it searches the built-in list in Place.
 */
@Injectable()
export class PlacesService {
  private log = new Logger('Places');
  constructor(private prisma: PrismaService, @Inject(APP_CONFIG) private cfg: AppConfig) {}

  async suggest(q: string, session: string): Promise<CitySuggestion[]> {
    const s = q.trim();
    if (s.length < 2) return [];
    if (this.cfg.googleMapsKey) {
      try {
        return await this.googleSuggest(s, session);
      } catch (e) {
        this.log.warn(`Google city search failed, using the built-in list: ${(e as Error).message}`);
      }
    }
    const rows = await this.prisma.place.findMany({ where: { name: { contains: s, mode: 'insensitive' } }, orderBy: { name: 'asc' }, take: 8 });
    return rows.map((p) => ({ id: p.id, name: p.name, detail: [p.district, p.state].filter(Boolean).join(', ') }));
  }

  /** Turns a suggestion id into a stored Place. */
  async resolve(id: string, session: string): Promise<CityPlace> {
    if (!id.startsWith(G)) {
      const p = await this.prisma.place.findUnique({ where: { id } }).catch(() => null);
      if (!p) throw new NotFoundException('We could not find that city. Search again.');
      return { id: p.id, name: p.name, state: p.state };
    }
    const googleId = id.slice(G.length);
    if (!/^[\w-]{10,300}$/.test(googleId)) throw new BadRequestException('We could not find that city. Search again.');
    const known = await this.prisma.place.findUnique({ where: { googleId } });
    if (known) return { id: known.id, name: known.name, state: known.state };
    if (!this.cfg.googleMapsKey) throw new ServiceUnavailableException('City search is not available right now.');

    const d = await this.google<{
      location?: { latitude: number; longitude: number };
      addressComponents?: { longText: string; types: string[] }[];
    }>(`/places/${encodeURIComponent(googleId)}?sessionToken=${encodeURIComponent(session)}&languageCode=en`, 'GET', undefined, 'location,addressComponents');
    const part = (type: string) => d.addressComponents?.find((c) => c.types.includes(type))?.longText ?? '';
    // A town or village (Pithapuram), or an area inside a city (Miyapur, Hyderabad). The area keeps its city
    // beside it, so the name stays clear and two areas with the same name in one state stay apart.
    const town = part('locality') || part('administrative_area_level_3') || part('administrative_area_level_2');
    const area = part('sublocality_level_1') || part('sublocality') || part('neighborhood');
    const name = area && area !== town ? (town ? `${area}, ${town}` : area) : town;
    if (!d.location || !name) throw new NotFoundException('We could not find that city. Search again.');
    const state = part('administrative_area_level_1');
    const data = { name, state, district: part('administrative_area_level_2'), lat: d.location.latitude, lon: d.location.longitude, googleId };
    // A city with the same name and state may already be in the built-in list: link it to Google instead of adding it twice.
    const p = await this.prisma.place.upsert({ where: { name_state: { name, state } }, create: data, update: { googleId, lat: data.lat, lon: data.lon } });
    return { id: p.id, name: p.name, state: p.state };
  }

  private async googleSuggest(input: string, session: string): Promise<CitySuggestion[]> {
    const r = await this.google<{
      suggestions?: { placePrediction?: { placeId: string; structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } }; text?: { text: string } } }[];
    }>('/places:autocomplete', 'POST', {
      input,
      // Cities, towns and villages, and areas inside a city such as Miyapur, so nearness can be worked out closely.
      includedPrimaryTypes: ['locality', 'sublocality', 'neighborhood', 'administrative_area_level_3'],
      includedRegionCodes: ['in'],
      // Names in English letters: the city is stored and matched by this name.
      languageCode: 'en',
      sessionToken: session,
    }, 'suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.text');
    return (r.suggestions ?? [])
      .map((x) => x.placePrediction)
      .filter((p): p is NonNullable<typeof p> => !!p?.placeId)
      .map((p) => ({
        id: G + p.placeId,
        name: p.structuredFormat?.mainText?.text ?? p.text?.text ?? '',
        detail: (p.structuredFormat?.secondaryText?.text ?? '').replace(/,?\s*India$/, ''),
      }))
      .filter((p) => p.name);
  }

  private async google<T>(path: string, method: 'GET' | 'POST', body: unknown, fieldMask: string): Promise<T> {
    const res = await fetch(GOOGLE + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': this.cfg.googleMapsKey, 'X-Goog-FieldMask': fieldMask },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Google Places ${res.status}`);
    return (await res.json()) as T;
  }
}
