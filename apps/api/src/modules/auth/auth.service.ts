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

  async register(dto: RegisterDto) {
    if (this.config.get('ALLOW_REGISTRATION') === 'false') throw new ConflictException('Organization registration is disabled');
    const exists = await this.masterRepo.findOneBy({ email: dto.email });
    if (exists) throw new ConflictException('Email already registered');

    const passwordHash = await bcrypt.hash(dto.password, 12);
    return this.masterRepo.manager.transaction(async tx => {
      const org = await tx.save(Organization, { name: dto.organization.trim() });
      const master = tx.create(Master, {
      organizationId: org.id, role: 'owner',
      name: dto.name,
      email: dto.email,
      passwordHash,
    });
    await tx.save(master);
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

  async validateMaster(id: string): Promise<Master | null> {
    return this.masterRepo.findOneBy({ id, isActive: true });
  }

  private generateTokens(master: Master) {
    const payload = { sub: master.id, email: master.email };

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
        name: master.name,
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
      const master = await this.masterRepo.findOneBy({ id: payload.sub });
      if (!master?.isActive) throw new UnauthorizedException();
      return this.generateTokens(master);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }
}
