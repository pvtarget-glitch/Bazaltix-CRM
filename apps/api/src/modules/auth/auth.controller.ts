import { Controller, Get, Post, Body, Req, Res, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('hub/search')
  async search(@Req() req: Request, @Res() res: Response) {
    res.set('Cache-Control', 'no-store');
    const auth = req.get('Authorization') || '';
    const feed = auth.startsWith('Bearer ') &&
      await this.authService.hubSearch(req.get('Origin'), auth.slice(7), req.body?.query).catch(() => null);
    if (feed) res.status(200).json(feed);
    else res.status(403).json({});
  }

  @Get('hub/workspace')
  async workspace(@Req() req: Request, @Res() res: Response) {
    res.set('Cache-Control', 'no-store');
    const auth = req.get('Authorization') || '';
    const feed = auth.startsWith('Bearer ') &&
      await this.authService.hubWorkspace(req.get('Origin'), auth.slice(7)).catch(() => null);
    if (feed) res.json(feed);
    else res.status(403).json({});
  }

  @Get('hub/inbox')
  async inbox(@Req() req: Request, @Res() res: Response) {
    res.set('Cache-Control', 'no-store');
    const auth = req.get('Authorization') || '';
    const feed = auth.startsWith('Bearer ') &&
      await this.authService.hubInbox(req.get('Origin'), auth.slice(7)).catch(() => null);
    if (feed) res.json(feed);
    else res.status(403).json({});
  }

  @Post('hub')
  async hub(@Req() req: Request, @Res() res: Response) {
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'" });
    const token = req.is('application/x-www-form-urlencoded') &&
      await this.authService.hubLogin(req.get('Origin'), req.body?.ticket).catch(() => null);
    if (!token) res.status(403).send('<p>Вход через Hub недоступен. <a href="/login">Войти локально</a></p>');
    else res.status(200).send(`<meta name="session" content="${token}"><script src="/hub-entry.js" defer></script>`);
  }

  @Get('setup')
  setup() { return this.authService.setup(); }

  @Post('register')
  @ApiOperation({ summary: 'Register a new master' })
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.register(dto);
    this.setRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, master: result.master };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login master' })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.login(dto);
    this.setRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, master: result.master };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    // Read refresh token from httpOnly cookie, fallback to body
    const token = req.cookies?.refresh_token || req.body?.refreshToken;
    if (!token) {
      res.status(401).json({ message: 'No refresh token' });
      return;
    }
    const result = await this.authService.refresh(token);
    this.setRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, master: result.master };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout and clear refresh token' })
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie('refresh_token', { path: '/api/auth' });
    return { message: 'Logged out' };
  }

  private setRefreshCookie(res: Response, token: string) {
    res.cookie('refresh_token', token, {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === 'true',
      sameSite: 'strict',
      path: '/api/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });
  }
}
