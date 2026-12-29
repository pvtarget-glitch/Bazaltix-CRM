import { version } from './version';
import { NestFactory, Reflector } from '@nestjs/core';
import { ClassSerializerInterceptor, ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { IoAdapter } from '@nestjs/platform-socket.io';
import * as cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const keys = [process.env.JWT_SECRET, process.env.JWT_REFRESH_SECRET];
  if (keys.some(k => !k || k.length < 32) || keys[0] === keys[1]) {
    throw new Error('Set two distinct JWT secrets of at least 32 characters');
  }
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
  // Cookie parser (for httpOnly refresh tokens)
  app.use(cookieParser());

  // Global prefix
  app.setGlobalPrefix('api');

  // CORS
  const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
  app.enableCors({
    origin: corsOrigin.includes(',') ? corsOrigin.split(',').map(s => s.trim()) : corsOrigin,
    credentials: true,
  });

  // Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // WebSockets
  app.useWebSocketAdapter(new IoAdapter(app));

  // Global exception filter
  app.useGlobalFilters(new GlobalExceptionFilter());

  // Swagger
  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Bazaltix CRM API')
      .setDescription('Service orders, clients and bookings')
      .setVersion(version)
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document);
    console.log(`📖 Swagger: http://localhost:${process.env.PORT || 3000}/docs`);
  }

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`🚀 API running on http://localhost:${port}/api`);
}

bootstrap();
