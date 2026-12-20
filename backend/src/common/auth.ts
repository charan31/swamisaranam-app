import { CanActivate, createParamDecorator, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma.service';
import { Role } from '../generated/prisma/client';

export interface AuthUser {
  id: string;
  role: Role;
  displayName: string;
}

export const Public = () => SetMetadata('isPublic', true);
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);

export const CurrentUser = createParamDecorator((_d: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user);

/**
 * Checks the access token, then loads the user from the database. The role comes from the database on every
 * request, never from the token, so a role change or a suspension applies at once.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private jwt: JwtService, private prisma: PrismaService, private reflector: Reflector) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>('isPublic', [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;
    const req = ctx.switchToHttp().getRequest();
    const h: string = req.headers.authorization ?? '';
    if (!h.startsWith('Bearer ')) throw new UnauthorizedException();
    let sub: string;
    try {
      sub = (await this.jwt.verifyAsync(h.slice(7))).sub;
    } catch {
      throw new UnauthorizedException();
    }
    const u = await this.prisma.user.findUnique({ where: { id: sub }, select: { id: true, role: true, status: true, displayName: true } });
    if (!u || u.status !== 'ACTIVE') throw new UnauthorizedException();
    req.user = { id: u.id, role: u.role, displayName: u.displayName } satisfies AuthUser;

    const roles = this.reflector.getAllAndOverride<Role[]>('roles', [ctx.getHandler(), ctx.getClass()]);
    if (roles && !roles.includes(u.role)) throw new ForbiddenException('You do not have access to this.');
    return true;
  }
}
