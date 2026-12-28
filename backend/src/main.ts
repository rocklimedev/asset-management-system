import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { registerBodyParsers } from './common/body-parsers';
import * as express from 'express';
import * as path from 'path';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  registerBodyParsers(app);

  // ============================
  // CORS
  // ============================
  const allowedOrigins = [
    'http://localhost:3000',
    'http://localhost:5173',
    'https://rocklime-asset-manager.vercel.app',
    'https://itos.spsyndicate.net',
  ];

  app.enableCors({
    origin: (origin, callback) => {
      // Allow requests without an Origin header
      // (Postman, curl, server-to-server, etc.)
      if (!origin) {
        return callback(null, true);
      }

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      console.log('CORS blocked origin:', origin);
      return callback(new Error('Not allowed by CORS'), false);
    },

    credentials: true,

    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],

    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'Origin', 'X-Requested-With'],
  });

  // ============================
  // GLOBAL API PREFIX
  // ============================
  app.setGlobalPrefix('api');

  // ============================
  // LOCAL PHOTOS AND BILLS
  // Off unless SERVE_LOCAL_FILES=true. For a private local install only: in
  // production, serve the storage folder from your CDN or a protected origin.
  // ============================
  if (process.env.SERVE_LOCAL_FILES === 'true') {
    app.use(
      '/cdn',
      express.static(path.resolve(process.env.CDN_STORAGE_ROOT || './storage/cdn'), {
        index: false,
        dotfiles: 'deny',
        maxAge: '7d',
        setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
      }),
    );
  }

  // ============================
  // VALIDATION
  // ============================
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // ============================
  // START SERVER
  // ============================
  const port = Number(process.env.PORT || 4000);

  await app.listen(port);

  console.log(`API running on port ${port}`);
}

bootstrap();
