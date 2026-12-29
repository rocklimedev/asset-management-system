import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { IsBoolean, IsIn, IsString, MaxLength } from 'class-validator';
import { RequirePermissions } from '../../common/decorator/roles.decorator';
import { CliqNotifications } from './cliq-notifications.service';

class ConfigDto {
  @IsBoolean() enabled!: boolean;
  @IsIn(['channel','chat']) destinationType!: 'channel' | 'chat';
  @IsString() @MaxLength(255) destination!: string;
}

@Controller('cliq-notifications')
@RequirePermissions('integrations:manage')
export class CliqNotificationsController {
  constructor(private readonly service: CliqNotifications) {}
  @Get() settings() { return this.service.settings(); }
  @Patch() configure(@Body() dto: ConfigDto) { return this.service.configure(dto); }
  @Post('test') test() { return this.service.test(); }
  @Post(':id/retry') retry(@Param('id', ParseUUIDPipe) id: string) { return this.service.retry(id); }
}
