import { createClient } from 'redis';
import { Service } from '../services/entities/service.entity';
import {
  Injectable, UnauthorizedException, ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { Organization } from '../team/entities';
import { Master } from '../masters/entities/master.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(Master)
    private readonly masterRepo: Repository<Master>,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async hubLogin(origin: string | undefined, ticket: unknown): Promise<string | null> {
    const issuer = this.config.get<string>('BAZALTIX_HUB_ORIGIN');
    const secret = this.config.get<string>('BAZALTIX_HUB_KEY');
    const url = this.config.get<string>('REDIS_URL');
    if (!issuer || origin !== issuer || !secret || !/^[a-f0-9]{64}$/.test(secret) ||
        !url || typeof ticket !== 'string' || ticket.length > 2048) return null;
    const grant = this.jwtService.verify(ticket, {
      secret, algorithms: ['HS256'], issuer, audience: 'bazaltix:crm',
    });
    const now = Math.floor(Date.now() / 1000);
    if (!Number.isInteger(grant.iat) || grant.iat > now || grant.exp !== grant.iat + 30 ||
        grant.aud !== 'bazaltix:crm' || typeof grant.sub !== 'string' ||
        typeof grant.account !== 'string' || !grant.account || typeof grant.jti !== 'string' ||
        !/^[a-f0-9]{48}$/.test(grant.jti)) return null;
    const master = await this.masterRepo.findOneBy({ email: grant.account, isActive: true });
    if (!master) return null;
    const redis = createClient({ url, socket: { connectTimeout: 2000, reconnectStrategy: false } });
    redis.on('error', () => { /* command rejection fails closed */ });
    try {
      await redis.connect();
      if (!(await redis.set('bazaltix:hub:' + grant.jti, '1', { NX: true, EX: 60 })) ||
          grant.exp * 1000 <= Date.now()) return null;
      return this.jwtService.sign({ sub: master.id, email: master.email, ver: master.sessionVersion },
        { expiresIn: 900 });
    } finally {
      if (redis.isOpen) await redis.disconnect();
    }
  }

  private get registrationMode() {
    return this.config.get<string>('ALLOW_REGISTRATION', 'first');
  }

  async setup() {
    const firstRun = !(await this.masterRepo.manager.exists(Organization));
    const mode = this.registrationMode;
    return { firstRun, registrationOpen: mode === 'true' || (mode === 'first' && firstRun) };
  }

  async register(dto: RegisterDto) {
    if (!(await this.setup()).registrationOpen) {
      throw new ConflictException('Organization registration is disabled');
    }
    const passwordHash = await bcrypt.hash(dto.password, 12);
    return this.masterRepo.manager.transaction(async tx => {
      // Serialize concurrent setup attempts and recheck inside the transaction.
      await tx.query('LOCK TABLE organizations IN SHARE ROW EXCLUSIVE MODE');
      if (this.registrationMode === 'first' && await tx.exists(Organization)) {
        throw new ConflictException('Organization registration is disabled');
      }
      if (await tx.existsBy(Master, { email: dto.email })) {
        throw new ConflictException('Email already registered');
      }
      const org = await tx.save(Organization, { name: dto.organization });
      const master = await tx.save(tx.create(Master, {
        organizationId: org.id, role: 'owner', language: dto.language ?? 'ru',
        name: dto.name, email: dto.email, passwordHash,
      }));
      if (dto.service) {
        const { name, durationMinutes, price } = dto.service;
        await tx.save(Service, { masterId: master.id, name, durationMinutes, price });
      }
      return this.generateTokens(master);
    });
  }

  async login(dto: LoginDto) {
    const master = await this.masterRepo.findOneBy({ email: dto.email });
    if (!master?.isActive) throw new UnauthorizedException('Invalid credentials');

    const valid = await bcrypt.compare(dto.password, master.passwordHash);
    if (!valid) throw new UnauthorizedException('Invalid credentials');

    return this.generateTokens(master);
  }

  async validateMaster(id: string, version = 0): Promise<Master | null> {
    if (!id || !Number.isInteger(version)) return null;
    return this.masterRepo.findOneBy({ id, isActive: true, sessionVersion: version });
  }

  private generateTokens(master: Master) {
    const payload = { sub: master.id, email: master.email, ver: master.sessionVersion };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.jwtService.sign(payload, {
      secret: this.config.get('JWT_REFRESH_SECRET'),
      expiresIn: this.config.get('JWT_REFRESH_EXPIRES_IN', '7d'),
    });

    return {
      accessToken,
      refreshToken,
      master: {
        id: master.id, role: master.role, language: master.language,
        name: master.name, phone: master.phone, description: master.description,
        email: master.email,
        telegramBotUsername: master.telegramBotUsername,
        botIsRunning: master.botIsRunning,
      },
    };
  }

  async refresh(refreshToken: string) {
    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: this.config.get('JWT_REFRESH_SECRET'),
      });
      const master = await this.validateMaster(payload.sub, payload.ver);
      if (!master?.isActive) throw new UnauthorizedException();
      return this.generateTokens(master);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }
}
