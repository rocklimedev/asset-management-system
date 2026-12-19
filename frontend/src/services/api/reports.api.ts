import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

import type { RootState } from '../store';
import { BACKEND } from '../../lib/api';

// ============================================================
// TYPES
// ============================================================

export interface ReportFilters {
  organisationId?: string;
  kind?: string;
  categoryId?: string;
  locationId?: string;
  from?: string;
  to?: string;
}

// ============================================================
// ASSET REPORT
// ============================================================

export interface AssetReportItem {
  id: string;
  assetTag?: string;
  name?: string;
  kind?: string;
  status?: string;
  condition?: string;
  purchasePrice?: number | string | null;
  purchaseDate?: string | null;

  category?: {
    id?: string;
    name?: string;
    [key: string]: unknown;
  } | null;

  vendor?: {
    id?: string;
    name?: string;
    [key: string]: unknown;
  } | null;

  location?: {
    id?: string;
    name?: string;
    [key: string]: unknown;
  } | null;

  [key: string]: unknown;
}

export interface AssetReportResponse {
  generatedAt: string;
  totalAssets: number;
  totalValue: number;
  byKind: Record<string, number>;
  items: AssetReportItem[];
}

// ============================================================
// INVENTORY REPORT
// ============================================================

export interface InventoryReportItem {
  asset: string;
  unitCode: string;
  serialNumber: string;
  quantity: number;
}

interface InventoryCategoryData {
  name: string;
  total: number;
  rows: InventoryReportItem[];
}

export interface InventoryReportResponse {
  generatedAt: string;
  totalUnassigned: number;
  totalCategories: number;
  categories: InventoryCategoryData[];
}

// ============================================================
// ASSIGNED REPORT
// ============================================================

export interface AssignedReportItem {
  assignmentId: string;
  employee: {
    id: string;
    name: string;
    code: string;
    company: string | null;
    designation: string | null;
  } | null;
  systemId: string | null;
  systemTag: string | null;
  id: string;
  assetTag?: string;
  name?: string;
  category?: string | null;
  assignedTo?: string | null;
  assignedAt?: string | null;
}

export interface AssignedReportResponse {
  generatedAt: string;
  totalAssigned: number;
  items: AssignedReportItem[];
}

// ============================================================
// DAMAGED REPORT
// ============================================================

export interface DamagedReportItem {
  id: string;
  assetTag?: string;
  name?: string;
  status?: string;
  condition?: string;
  location?: string | null;
  notes?: string | null;
}

export interface DamagedReportResponse {
  generatedAt: string;
  totalDamaged: number;
  items: DamagedReportItem[];
}

// ============================================================
// STATUS REPORT
// ============================================================

export interface StatusReportBreakdown {
  status: string;
  count: number;
}

export interface StatusReportResponse {
  generatedAt: string;
  total: number;
  breakdown: StatusReportBreakdown[];
}

// ============================================================
// SYSTEMS REPORT (System IT Data)
// ============================================================

export interface SystemsReportField {
  label: string;
  value: string;
}

export interface SystemsReportItem {
  id: string;
  company: string;
  /** "PC NAME" | "MAC NAME" | "MACBOOK NAME" | "LAPTOP NAME" */
  nameLabel: string;
  name: string;
  holder: string;
  fields: SystemsReportField[];
}

export interface SystemsReportResponse {
  generatedAt: string;
  totalSystems: number;
  byCompany: Record<string, number>;
  items: SystemsReportItem[];
}

// ============================================================
// EXPORT TYPES
// ============================================================

export type ReportType = 'assets' | 'inventory' | 'assigned' | 'damaged' | 'by-status' | 'systems';

export type ReportExportFormat = 'pdf' | 'excel';

// ============================================================
// API
// ============================================================

export const reportsApi = createApi({
  reducerPath: 'reportsApi',

  baseQuery: fetchBaseQuery({
    baseUrl: BACKEND,

    prepareHeaders: (headers, { getState }) => {
      const state = getState() as RootState;

      const token = localStorage.getItem('accessToken');

      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      headers.set('Content-Type', 'application/json');

      return headers;
    },
  }),

  tagTypes: ['Report'],

  endpoints: (builder) => ({
    // ========================================================
    // ASSETS
    // ========================================================

    getAssetReport: builder.query<AssetReportResponse, ReportFilters>({
      query: (filters = {}) => ({
        url: '/reports/assets',
        method: 'GET',
        params: filters,
      }),

      providesTags: [
        {
          type: 'Report',
          id: 'ASSETS',
        },
      ],
    }),

    // ========================================================
    // INVENTORY
    // ========================================================

    getInventoryReport: builder.query<InventoryReportResponse, ReportFilters>({
      query: (filters = {}) => ({
        url: '/reports/inventory',
        method: 'GET',
        params: filters,
      }),

      providesTags: [
        {
          type: 'Report',
          id: 'INVENTORY',
        },
      ],
    }),

    // ========================================================
    // ASSIGNED
    // ========================================================

    getAssignedReport: builder.query<AssignedReportResponse, ReportFilters>({
      query: (filters = {}) => ({
        url: '/reports/assigned',
        method: 'GET',
        params: filters,
      }),

      providesTags: [
        {
          type: 'Report',
          id: 'ASSIGNED',
        },
      ],
    }),

    // ========================================================
    // DAMAGED
    // ========================================================

    getDamagedReport: builder.query<DamagedReportResponse, ReportFilters>({
      query: (filters = {}) => ({
        url: '/reports/damaged',
        method: 'GET',
        params: filters,
      }),

      providesTags: [
        {
          type: 'Report',
          id: 'DAMAGED',
        },
      ],
    }),

    // ========================================================
    // BY STATUS
    // ========================================================

    getReportByStatus: builder.query<StatusReportResponse, ReportFilters>({
      query: (filters = {}) => ({
        url: '/reports/by-status',
        method: 'GET',
        params: filters,
      }),

      providesTags: [
        {
          type: 'Report',
          id: 'BY_STATUS',
        },
      ],
    }),

    // ========================================================
    // SYSTEMS (IT data sheet)
    // ========================================================

    getSystemsReport: builder.query<SystemsReportResponse, ReportFilters>({
      query: (filters = {}) => ({
        url: '/reports/systems',
        method: 'GET',
        params: filters,
      }),

      providesTags: [
        {
          type: 'Report',
          id: 'SYSTEMS',
        },
      ],
    }),
  }),
});

// ============================================================
// HOOKS
// ============================================================

export const {
  useGetAssetReportQuery,
  useGetInventoryReportQuery,
  useGetAssignedReportQuery,
  useGetDamagedReportQuery,
  useGetReportByStatusQuery,
  useGetSystemsReportQuery,
} = reportsApi;

export default reportsApi;

// ============================================================
// DOWNLOAD HELPER
// ============================================================

export async function downloadReport(
  type: ReportType,
  format: ReportExportFormat,
  filters: ReportFilters = {},
) {
  const params = new URLSearchParams();

  params.set('format', format);

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      params.set(key, String(value));
    }
  });

  const token = localStorage.getItem('accessToken');

  const response = await fetch(`${BACKEND}/reports/${type}/export?${params.toString()}`, {
    method: 'GET',
    headers: token
      ? {
          Authorization: `Bearer ${token}`,
        }
      : undefined,
  });

  if (!response.ok) {
    throw new Error(`Failed to download report (${response.status})`);
  }

  const blob = await response.blob();

  const disposition = response.headers.get('Content-Disposition');

  let filename = `${type === 'systems' ? 'system-it-data' : `asset-report-${type}`}.${format === 'excel' ? 'xlsx' : 'pdf'}`;

  const match = disposition?.match(/filename="?([^"]+)"?/i);

  if (match?.[1]) {
    filename = match[1];
  }

  const url = window.URL.createObjectURL(blob);

  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = filename;

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  window.URL.revokeObjectURL(url);
}
