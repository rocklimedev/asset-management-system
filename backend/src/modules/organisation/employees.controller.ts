import type { Response } from 'express';
import { Res, Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';

import { EmployeesService } from './employees.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';

import { RequirePermissions } from '@/common/decorator/roles.decorator';
import { CurrentUser, AuthUser } from '@/common/decorator/current-user.decorator';

@Controller('employees')
export class EmployeesController {
  constructor(private readonly service: EmployeesService) {}

  // ============================================================
  // GET ALL EMPLOYEES
  // ============================================================

  @Get()
  findAll(
    @Query('search') search?: string,
    @Query('organisationId') organisationId?: string,
    @Query('departmentId') departmentId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
  ) {
    return this.service.findAll({
      search,
      organisationId,
      departmentId,
      status,
      page: page ? Number(page) : 1,
    });
  }

  // ============================================================
  // GET SINGLE EMPLOYEE
  // ============================================================

  @Get(':id/equipment-signoff')
  async signoff(@Param('id') id: string, @Res() response: Response) {
    const document = await this.service.signoff(id);
    response.setHeader('Cache-Control', 'private, no-store');
    response.attachment('equipment-signoff.docx').send(document);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  // ============================================================
  // CREATE EMPLOYEE
  // ============================================================

  @Post()
  create(@Body() dto: CreateEmployeeDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, user);
  }

  // ============================================================
  // UPDATE EMPLOYEE
  // ============================================================

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateEmployeeDto, @CurrentUser() user: AuthUser) {
    return this.service.update(id, dto, user);
  }

  // ============================================================
  // REMOVE / EXIT EMPLOYEE
  // ============================================================

  @Delete(':id/record')
  @RequirePermissions('assets:write')
  deleteRecord(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.deleteRecord(id, user);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(id, user);
  }
}
