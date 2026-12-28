import { SetMetadata } from '@nestjs/common';

/** The role for people who only use ITOS to see their own equipment and raise requests. */
export const EMPLOYEE_ROLE = 'employee';
export const isEmployeeRole = (name?: string | null) => (name ?? '').trim().toLowerCase() === EMPLOYEE_ROLE;

/** Routes an Employee may use. Every other route is closed to that role. */
export const SELF_SERVICE_KEY = 'selfService';
export const SelfService = () => SetMetadata(SELF_SERVICE_KEY, true);
