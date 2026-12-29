import { ConnectorsModule } from '../connectors/connectors.module';
import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CdnModule } from '../cdn/cdn.module';
import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';

@Module({ imports: [AuditModule, CdnModule, ConnectorsModule], controllers: [RequestsController], providers: [RequestsService] })
export class RequestsModule {}
