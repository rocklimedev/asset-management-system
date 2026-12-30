// @ts-check
import { lazy, Suspense } from 'react';
import { Route, Routes, Navigate, Outlet, useLocation, useSearchParams } from 'react-router-dom';
import ApplicationLayout from '../components/layout/ApplicationLayout';
import AuthLayout from '../components/layout/AuthLayout';
import LoginPage from '../pages/Login';
import { useAuth } from '../services/context/AuthContext';
import { useAccess } from '../simple/access';

// Each module loads on first visit, so the sign-in screen and the
// first page open quickly instead of downloading the whole app.
const Dashboard = lazy(() => import('../pages/Dashboard'));
const AssetManager = lazy(() => import('../pages/AssetManager'));
const WorkstationEditor = lazy(() => import('../pages/WorkstationEditor'));
const AssetCategories = lazy(() => import('../pages/AssetCategories'));
const RepairMaintenance = lazy(() => import('../pages/RepairMaintenance'));
const Inventory = lazy(() => import('../pages/Inventory'));
const AssetCreate = lazy(() => import('../pages/AssetCreate'));
const AssetMerge = lazy(() => import('../pages/AssetMerge'));
const PeopleDirectory = lazy(() => import('../pages/PeopleDirectory'));
const Reports = lazy(() => import('../pages/Reports'));
const RolesPermissions = lazy(() => import('../pages/RolesPermissions'));
const ActivityLogs = lazy(() => import('../pages/ActivityLogs'));
const SettingsPage = lazy(() => import('../pages/Settings'));
const ConnectorsPage = lazy(() => import('../pages/Connectors'));
const Communication = lazy(() => import('../pages/Communication'));
const CommunicationOverview = lazy(() =>
  import('../components/communication/CommunicationPages').then((m) => ({
    default: m.OverviewPage,
  })),
);
const CommunicationNewHire = lazy(() =>
  import('../components/communication/CommunicationPages').then((m) => ({
    default: m.NewHirePage,
  })),
);
const CommunicationOnboarding = lazy(() =>
  import('../components/communication/CommunicationPages').then((m) => ({
    default: m.OnboardingPage,
  })),
);
const CommunicationChannels = lazy(() =>
  import('../components/communication/CommunicationPages').then((m) => ({
    default: m.ChannelsPage,
  })),
);
const CommunicationBots = lazy(() =>
  import('../components/communication/CommunicationPages').then((m) => ({ default: m.BotsPage })),
);
const CommunicationProfiles = lazy(() =>
  import('../components/communication/CommunicationPages').then((m) => ({
    default: m.ProfilesPage,
  })),
);
const CommunicationSetup = lazy(() =>
  import('../components/communication/CommunicationPages').then((m) => ({ default: m.SetupPage })),
);
const Item = lazy(() => import('../simple/Item'));
const AddItem = lazy(() => import('../simple/Add'));
const Person = lazy(() => import('../simple/Person'));
const SoftwarePage = lazy(() => import('../simple/Software'));
const Stock = lazy(() => import('../simple/Stock'));
const Give = lazy(() => import('../simple/Custody').then((m) => ({ default: m.Give })));
const TakeBack = lazy(() => import('../simple/Custody').then((m) => ({ default: m.TakeBack })));
const Companies = lazy(() => import('../simple/More').then((m) => ({ default: m.Companies })));
const CardPage = lazy(() => import('../simple/Cards').then((m) => ({ default: m.CardPage })));
const ScanPage = lazy(() => import('../simple/Scan'));
const Barcodes = lazy(() => import('../simple/Barcodes'));
const PcBuild = lazy(() => import('../simple/PcBuild'));
const Pcs = lazy(() => import('../simple/Pcs').then((m) => ({ default: m.Pcs })));
const WorkstationBuild = lazy(() => import('../simple/PcBuild').then((m) => ({ default: m.WorkstationBuild })));
const Workstations = lazy(() => import('../simple/Pcs').then((m) => ({ default: m.Workstations })));
const WorkstationPage = lazy(() => import('../simple/Pcs').then((m) => ({ default: m.WorkstationPage })));
const PcPage = lazy(() => import('../simple/Pcs').then((m) => ({ default: m.PcPage })));
const Requests = lazy(() => import('../simple/Requests'));
const EmployeeHome = lazy(() => import('../simple/Home'));
const SavedForm = lazy(() => import('../simple/Forms').then((m) => ({ default: m.SavedForm })));
const Slip = lazy(() => import('../simple/Forms').then((m) => ({ default: m.Slip })));
const SoftwareList = lazy(() => import('../pages/SoftwareList'));
const Network = lazy(() => import('../pages/Network'));
const NetworkDirectory = lazy(() => import('../pages/NetworkDirectory'));

// Preserve old Computer Builds links and their query parameters.
function SystemsRedirect() {
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  next.set('view', 'computers');
  return <Navigate to={`/asset-manager?${next.toString()}`} replace />;
}

function PeopleRedirect({ accounts = false }) {
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  if (accounts && !next.has('filter')) next.set('filter', 'with-login');
  return <Navigate to={`/employees${next.size ? `?${next.toString()}` : ''}`} replace />;
}

function RequireAuth() {
  const { isAuthenticated } = useAuth();
  const { pathname } = useLocation();
  // A scanned label opens after signing in, instead of the dashboard.
  const next = /^\/(?:cards?|scan)\/./.test(pathname) ? pathname : undefined;
  return isAuthenticated ? <Outlet /> : <Navigate to="/login" state={{ next }} replace />;
}

function RequireGuest() {
  const { isAuthenticated } = useAuth();
  const { state } = useLocation();
  return isAuthenticated ? <Navigate to={state?.next ?? '/'} replace /> : <Outlet />;
}

/** Employees get a small app of their own. The server refuses everything else too. */
function StaffOnly() {
  const { employee } = useAccess();
  return employee ? <Navigate to="/" replace /> : <Outlet />;
}

function Landing() {
  const { employee } = useAccess();
  return employee ? <EmployeeHome /> : <Dashboard />;
}

export default function AppRoutes() {
  const { loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-sm text-muted-foreground">Loading…</div>
      </div>
    );
  }

  return (
    <Routes>
      {/* ================================================
          AUTH
      ================================================= */}

      <Route element={<RequireGuest />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
        </Route>
      </Route>

      {/* ================================================
          APPLICATION
      ================================================= */}

      <Route element={<RequireAuth />}>
        <Route element={<ApplicationLayout />}>
          <Route path="/" element={<Landing />} />
          <Route path="/requests" element={<Requests />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route element={<RequireAuth />}>
      <Route element={<StaffOnly />}>
        <Route path="/slip/:id" element={<Suspense fallback={null}><Slip /></Suspense>} />
        <Route path="/forms/:id" element={<Suspense fallback={null}><SavedForm /></Suspense>} />
        <Route element={<ApplicationLayout />}>
          <Route path="/give" element={<Give />} />
          <Route path="/take-back" element={<TakeBack />} />
          <Route path="/add" element={<AddItem />} />
          <Route path="/items" element={<Stock />} />
          <Route path="/items/:id" element={<Item />} />
          <Route path="/people" element={<PeopleRedirect />} />
          <Route path="/people/:id" element={<Person />} />
          <Route path="/apps" element={<Navigate to="/software" replace />} />
          <Route path="/apps/:id" element={<SoftwarePage />} />
          <Route path="/fix" element={<Navigate to="/repair-maintenance" replace />} />
          <Route path="/companies" element={<Companies />} />
          {/* Item cards are the boxes view of All items. */}
          <Route path="/cards" element={<Navigate to="/inventory?view=boxes" replace />} />
          {/* Both legacy URL spellings are scan entry points, never print views. */}
          <Route path="/card/:code" element={<ScanPage />} />
          <Route path="/cards/:code" element={<ScanPage />} />
          <Route path="/cards/:code/print" element={<CardPage />} />
          <Route path="/barcodes" element={<Barcodes />} />
          <Route path="/scan" element={<Navigate to="/barcodes" replace />} />
          <Route path="/scan/:code" element={<ScanPage />} />
          <Route path="/pcs" element={<Pcs />} />
          <Route path="/workstations" element={<Workstations />} />
          <Route path="/workstations/build" element={<WorkstationBuild />} />
          <Route path="/workstations/:id" element={<WorkstationPage />} />
          <Route path="/workstations/:id/build" element={<WorkstationBuild />} />
          <Route path="/pcs/build" element={<PcBuild />} />
          <Route path="/pcs/:id" element={<PcPage />} />
          <Route path="/pcs/:id/build" element={<PcBuild />} />
          <Route path="/asset-manager" element={<AssetManager />} />
          <Route path="/asset-manager/new" element={<WorkstationEditor />} />
          <Route path="/asset-manager/:systemId/edit" element={<WorkstationEditor />} />
          <Route path="/systems" element={<SystemsRedirect />} />
          <Route path="/repair-maintenance" element={<RepairMaintenance />} />
          <Route path="/inventory" element={<Inventory />} />
          <Route path="/inventory/new" element={<AssetCreate />} />
          <Route path="/inventory/merge" element={<AssetMerge key="select" />} />
          <Route path="/inventory/:assetId/merge" element={<AssetMerge key="asset" />} />
          <Route path="/inventory/:assetId/edit" element={<AssetCreate />} />
          <Route path="/employees" element={<PeopleDirectory />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/asset-categories" element={<AssetCategories />} />
          <Route path="/users" element={<PeopleRedirect accounts />} />
          <Route path="/users-roles" element={<PeopleRedirect accounts />} />
          <Route path="/roles-permissions" element={<RolesPermissions />} />
          <Route path="/activity-logs" element={<ActivityLogs />} />
          <Route path="/software" element={<SoftwareList />} />
          <Route path="/network" element={<Network />} />
          <Route
            path="/network/racks"
            element={<NetworkDirectory key="racks" collection="racks" />}
          />
          <Route
            path="/network/areas"
            element={<NetworkDirectory key="areas" collection="areas" />}
          />
          <Route path="/settings/connectors" element={<ConnectorsPage />} />
          <Route path="/communication" element={<Communication />}>
            <Route index element={<CommunicationOverview />} />
            <Route path="new-hire" element={<CommunicationNewHire />} />
            <Route path="onboarding" element={<CommunicationOnboarding />} />
            <Route path="channels" element={<CommunicationChannels />} />
            <Route path="bots" element={<CommunicationBots />} />
            <Route path="profiles" element={<CommunicationProfiles />} />
            <Route path="setup" element={<CommunicationSetup />} />
          </Route>
        </Route>
      </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
