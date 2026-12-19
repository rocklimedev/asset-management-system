import { ConfigModule } from '@nestjs/config';
import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';

import { CdnService } from './cdn.service';
import { CdnController } from './cdn.controller';

@Module({
  imports: [
    ConfigModule,
    MulterModule.register({
      // Keep uploads in memory until validation and storage selection.
      limits: {
        fileSize: 10 * 1024 * 1024,
      },
    }),
  ],

  providers: [CdnService],

  controllers: [CdnController],

  exports: [CdnService],
})
export class CdnModule {}
