import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module';
import { AuditModule } from '../audit/audit.module';
import { CdnModule } from '../cdn/cdn.module';
import { SimpleController } from './simple.controller';
import { SimpleService } from './simple.service';

@Module({ imports: [AssetsModule, AuditModule, CdnModule], controllers: [SimpleController], providers: [SimpleService] })
export class SimpleModule {}
