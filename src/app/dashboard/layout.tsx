'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  BarChart2,
  Settings,
  LogOut,
  Menu,
  X,
  Target,
  ShoppingBag,
  BriefcaseBusiness,
  Zap,
  TrendingUp,
  ChevronDown,
  FileBarChart2,
  Gauge,
  ClipboardList,
  Sparkles,
  HeartPulse,
  Smartphone,
  ScanSearch,
  CalendarDays,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { createClient } from '@/utils/supabase/client';
import ChatPanel from '@/components/ChatPanel';
import { BRANDS } from '@/services/barbri-brand-core';
import TenantWordmark from '@/components/TenantWordmark';
import {
  HOME_PATH,
  TEAM_PATH,
  canManageTenantUsers,
  clientSettingsPath,
  getDeploymentTenant,
  hasTenantWideAccess,
  isClientAllowedForTenant,
  partnerAccessMap,
  type AccessLevel,
  type ClientMembership,
  type ProfileRole,
} from '@/lib/tenant';

const tenant = getDeploymentTenant();

const CLIENTS = [
  {
    id: 'prepass',
    name: 'PrePass',
    defaultHref: '/dashboard',
    links: [
      { name: 'Overall Performance', href: '/dashboard', icon: LayoutDashboard },
      { name: 'Reporting v2', href: '/dashboard/reporting-v2', icon: FileBarChart2 },
      { name: 'App Performance', href: '/dashboard/app-performance', icon: Smartphone },
      { name: 'ATA Event', href: '/dashboard/ata-event', icon: CalendarDays },
      { name: 'Ad Analysis', href: '/dashboard/creatives', icon: Sparkles },
      { name: 'Monthly Report', href: '/dashboard/monthly-report', icon: FileBarChart2 },
      { name: 'GA4 Performance', href: '/dashboard/monthly-report/ga4-performance', icon: Gauge },
    ],
  },
  {
    id: 'spartaco',
    name: 'Spartaco',
    defaultHref: '/dashboard/spartaco/leads',
    links: [
      { name: 'Leads', href: '/dashboard/spartaco/leads', icon: BriefcaseBusiness },
      { name: 'eCommerce', href: '/dashboard/spartaco/ecommerce', icon: ShoppingBag },
      { name: 'Product Performance', href: '/dashboard/spartaco/products', icon: BarChart2 },
      { name: 'Brand Health', href: '/dashboard/spartaco/brand-health', icon: HeartPulse },
      { name: 'Product Wrap-Ups', href: '/dashboard/spartaco/wrapups', icon: ClipboardList },
      { name: 'Ad Analysis', href: '/dashboard/spartaco/creatives', icon: Sparkles },
    ],
  },
  {
    id: 'nsi',
    name: 'NSI',
    defaultHref: '/dashboard/nsi',
    links: [
      { name: 'Performance', href: '/dashboard/nsi', icon: Zap },
      { name: 'Monthly View', href: '/dashboard/nsi/monthly', icon: FileBarChart2 },
      { name: 'YTD Review', href: '/dashboard/nsi/ytd', icon: TrendingUp },
      { name: 'H1 Recap', href: '/dashboard/nsi/h1-recap', icon: ClipboardList },
      { name: 'Revenue Impact', href: '/dashboard/nsi/revenue', icon: TrendingUp },
      { name: 'Ad Analysis', href: '/dashboard/nsi/creatives', icon: Sparkles },
    ],
  },
  {
    id: 'turfli',
    name: 'Turfli',
    defaultHref: '/dashboard/turfli',
    links: [
      { name: 'Performance', href: '/dashboard/turfli', icon: BarChart2 },
    ],
  },
  {
    id: 'durodyne',
    name: 'Duro Dyne',
    defaultHref: '/dashboard/durodyne',
    links: [
      { name: 'Performance', href: '/dashboard/durodyne', icon: BarChart2 },
      { name: 'Sales Pipeline', href: '/dashboard/durodyne/sales-pipeline', icon: BriefcaseBusiness },
      { name: 'Ad Analysis', href: '/dashboard/durodyne/creatives', icon: Sparkles },
    ],
  },
  {
    id: 'goodgame',
    name: 'Good Game',
    defaultHref: '/dashboard/goodgame/sales',
    links: [
      { name: 'eCommerce', href: '/dashboard/goodgame/sales', icon: ShoppingBag },
      { name: 'Foot Traffic', href: '/dashboard/goodgame/foot-traffic', icon: Target },
      { name: 'Creative Deep Dive', href: '/dashboard/goodgame/creatives', icon: Sparkles },
      { name: 'All Data', href: '/dashboard/goodgame', icon: BarChart2 },
      { name: 'Organic Social', href: '/dashboard/goodgame/organic-social', icon: TrendingUp },
    ],
  },
  {
    id: 'bridgeway',
    name: 'Bridgeway',
    defaultHref: '/dashboard/bridgeway',
    links: [
      { name: 'Performance', href: '/dashboard/bridgeway', icon: BarChart2 },
    ],
  },
  {
    id: 'arabella',
    name: 'Arabella Hotel',
    defaultHref: '/dashboard/arabella',
    links: [
      { name: 'Performance', href: '/dashboard/arabella', icon: BarChart2 },
      { name: 'Ad Analysis', href: '/dashboard/arabella/creatives', icon: Sparkles },
    ],
  },
  {
    id: 'kinsey',
    name: 'Kinsey Design',
    defaultHref: '/dashboard/kinsey',
    links: [
      { name: 'Performance', href: '/dashboard/kinsey', icon: BarChart2 },
      { name: 'Ad Analysis', href: '/dashboard/kinsey/creatives', icon: Sparkles },
    ],
  },
  {
    id: 'state48',
    name: 'State Forty Eight',
    defaultHref: '/dashboard/state-forty-eight',
    links: [
      { name: 'Performance', href: '/dashboard/state-forty-eight', icon: BarChart2 },
    ],
  },
  {
    id: 'cba',
    name: 'CBA Glass',
    defaultHref: '/dashboard/cba',
    links: [
      { name: 'Performance', href: '/dashboard/cba', icon: BarChart2 },
      { name: 'Ad Analysis', href: '/dashboard/cba/creatives', icon: Sparkles },
    ],
  },
  {
    id: 'liferep',
    name: 'LifeRep',
    defaultHref: '/dashboard/liferep',
    links: [
      { name: 'Performance', href: '/dashboard/liferep', icon: BarChart2 },
    ],
  },
  {
    id: 'bloom',
    name: 'Bloom Aesthetics',
    defaultHref: '/dashboard/bloom',
    links: [
      { name: 'Performance', href: '/dashboard/bloom', icon: BarChart2 },
      { name: 'Ad Analysis', href: '/dashboard/bloom/creatives', icon: Sparkles },
    ],
  },
  {
    id: 'eicagency',
    name: 'EIC Agency',
    defaultHref: '/dashboard/eicagency',
    links: [
      { name: 'Paid Media Performance', href: '/dashboard/eicagency', icon: BarChart2 },
      { name: 'Lead Magnets', href: '/dashboard/eicagency/lead-magnets', icon: Target },
      { name: 'SEO Performance', href: '/dashboard/eicagency/seo', icon: ScanSearch },
      { name: 'Cold Outreach Performance', href: '/dashboard/eicagency/cold-outreach', icon: TrendingUp },
      { name: 'All Client Health', href: '/dashboard/eicagency/client-health', icon: HeartPulse, agencyOnly: true },
      { name: 'Performance MOF', href: '/dashboard/eicagency/mof', icon: TrendingUp },
      { name: 'Content Hub', href: '/dashboard/eicagency/social', icon: ClipboardList },
      { name: 'Creative Builder', href: '/dashboard/eicagency/creative-builder', icon: Sparkles, creativeBuilderOnly: true },
      { name: "Dustin's Social", href: '/dashboard/eicagency/dustins-social', icon: TrendingUp, privateToFullName: 'dustin' },
    ],
  },
  {
    id: 'champagne',
    name: 'Champagne Haus',
    defaultHref: '/dashboard/champagne',
    links: [
      { name: 'Events-Based Lead Gen', href: '/dashboard/champagne', icon: BarChart2 },
      { name: 'Halloween Campaign', href: '/dashboard/champagne/halloween', icon: BarChart2 },
      { name: 'Ad Analysis', href: '/dashboard/champagne/creatives', icon: Sparkles },
    ],
  },
  {
    id: 'barbri',
    name: 'BARBRI',
    agencyOnly: true,
    defaultHref: '/dashboard/barbri',
    links: [
      { name: '90-Day Growth Plan', href: '/dashboard/barbri', icon: FileBarChart2, agencyOnly: true },
    ],
  },
  {
    id: 'ihh',
    name: 'InfiniteHeart Health',
    defaultHref: '/dashboard/ihh',
    links: [
      { name: 'Performance', href: '/dashboard/ihh', icon: BarChart2 },
      { name: 'Ad Analysis', href: '/dashboard/ihh/creatives', icon: Sparkles },
    ],
  },
  {
    id: 'medibrane',
    name: 'Medibrane',
    defaultHref: '/dashboard/medibrane',
    links: [
      { name: 'Performance', href: '/dashboard/medibrane', icon: BarChart2 },
      { name: 'Ad Analysis', href: '/dashboard/medibrane/creatives', icon: Sparkles },
    ],
  },
  {
    id: 'aurit',
    name: 'Aurit Mediation',
    defaultHref: '/dashboard/aurit',
    links: [
      { name: 'Performance', href: '/dashboard/aurit', icon: BarChart2 },
      { name: 'Ad Analysis', href: '/dashboard/aurit/creatives', icon: Sparkles },
    ],
  },
  {
    id: 'elevate',
    name: 'Elevate',
    defaultHref: '/dashboard/elevate',
    links: [
      { name: 'Campaign Performance', href: '/dashboard/elevate', icon: CalendarDays },
    ],
  },
  {
    id: 'kang',
    name: 'Kang Foods',
    defaultHref: '/dashboard/kang',
    links: [
      { name: 'Meta Conversions', href: '/dashboard/kang', icon: BarChart2 },
    ],
  },
  ...BRANDS.map(brand => ({
    id: brand.id,
    name: brand.name,
    defaultHref: `/dashboard/${brand.id}`,
    links: [{ name: 'Performance', href: `/dashboard/${brand.id}`, icon: BarChart2 }],
  })),
] as const;

type ClientId = (typeof CLIENTS)[number]['id'];
type DashboardContext = ClientId;

const HIDDEN_REPORTING_DROPDOWN_CLIENT_IDS: ReadonlySet<ClientId> = new Set<ClientId>(['turfli', 'liferep']);

function detectClientFromPath(pathname: string): DashboardContext | null {
  const barbriBrand = BRANDS.find(brand => pathname === `/dashboard/${brand.id}` || pathname.startsWith(`/dashboard/${brand.id}/`));
  if (barbriBrand) return barbriBrand.id;
  if (pathname === '/dashboard/kang' || pathname.startsWith('/dashboard/kang/')) return 'kang';
  if (pathname.startsWith('/dashboard/spartaco')) return 'spartaco';
  if (pathname.startsWith('/dashboard/nsi')) return 'nsi';
  if (pathname.startsWith('/dashboard/turfli')) return 'turfli';
  if (pathname.startsWith('/dashboard/durodyne')) return 'durodyne';
  if (pathname.startsWith('/dashboard/goodgame')) return 'goodgame';
  if (pathname.startsWith('/dashboard/bridgeway')) return 'bridgeway';
  if (pathname.startsWith('/dashboard/arabella')) return 'arabella';
  if (pathname.startsWith('/dashboard/kinsey')) return 'kinsey';
  if (pathname.startsWith('/dashboard/state-forty-eight')) return 'state48';
  if (pathname.startsWith('/dashboard/cba')) return 'cba';
  if (pathname.startsWith('/dashboard/liferep')) return 'liferep';
  if (pathname.startsWith('/dashboard/bloom')) return 'bloom';
  if (pathname.startsWith('/dashboard/eicagency')) return 'eicagency';
  if (pathname.startsWith('/dashboard/champagne')) return 'champagne';
  if (pathname.startsWith('/dashboard/barbri')) return 'barbri';
  if (pathname.startsWith('/dashboard/ihh')) return 'ihh';
  if (pathname.startsWith('/dashboard/medibrane')) return 'medibrane';
  if (pathname.startsWith('/dashboard/aurit')) return 'aurit';
  if (pathname.startsWith('/dashboard/elevate')) return 'elevate';
  if (pathname === '/dashboard/settings' || pathname === TEAM_PATH || pathname === HOME_PATH) return null;
  return 'prepass';
}

type Profile = {
  role: ProfileRole;
  client_access: string[] | null; // null = all clients
  full_name: string | null;
  /** Partner tenants: client id → level from client_memberships (Masters: all 'admin'). */
  levels?: Record<string, AccessLevel>;
};

const DASHBOARD_FAVICON_VERSION = '20260505-dashboard';

// Clients this deployment may show at all (tenant portfolio cap).
const TENANT_CLIENTS = CLIENTS.filter((c) => isClientAllowedForTenant(tenant, c.id));

function getAllowedClients(profile: Profile | null): typeof CLIENTS[number][] {
  if (!profile) return [];
  if (!tenant.internalFeatures) {
    const levels = profile.levels ?? {};
    return TENANT_CLIENTS.filter((c) => c.id in levels);
  }
  if (hasTenantWideAccess(tenant, profile.role)) {
    return [...TENANT_CLIENTS];
  }
  // client role: restrict to client_access list
  const allowed = profile.client_access ?? [];
  return TENANT_CLIENTS.filter((c) => !('agencyOnly' in c && c.agencyOnly === true) && allowed.includes(c.id));
}

function getUserInitials(fullName: string | null | undefined, email: string): string {
  const nameParts = fullName?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (nameParts.length > 1) {
    return `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase();
  }
  if (nameParts.length === 1) {
    return nameParts[0].slice(0, 2).toUpperCase();
  }

  const emailName = email.split('@')[0]?.trim() ?? '';
  return emailName.slice(0, 2).toUpperCase() || tenant.agencyName.slice(0, 2).toUpperCase();
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [userEmail, setUserEmail] = useState('');
  const [creativeBuilderEnabled, setCreativeBuilderEnabled] = useState(false);
  useEffect(() => {
    if (!tenant.internalFeatures) return;
    const controller = new AbortController();
    fetch('/api/creative-studio/access', { cache: 'no-store', signal: controller.signal })
      .then(async response => response.ok ? response.json() : null)
      .then(result => { if (!controller.signal.aborted) setCreativeBuilderEnabled(result?.enabled === true); })
      .catch(() => { if (!controller.signal.aborted) setCreativeBuilderEnabled(false); });
    return () => controller.abort();
  }, []);
  const [activeClient, setActiveClient] = useState<DashboardContext>(() =>
    detectClientFromPath(pathname) ?? TENANT_CLIENTS[0]?.id ?? 'prepass'
  );

  useEffect(() => {
    const icons = !tenant.internalFeatures ? [
      { rel: 'icon', href: tenant.favicon, type: 'image/png' },
    ] : [
      { rel: 'shortcut icon', href: `/eic-favicon.ico?v=${DASHBOARD_FAVICON_VERSION}`, sizes: 'any' },
      { rel: 'icon', href: `/eic-favicon.ico?v=${DASHBOARD_FAVICON_VERSION}`, sizes: 'any' },
      { rel: 'icon', href: `/eic-favicon.svg?v=${DASHBOARD_FAVICON_VERSION}`, type: 'image/svg+xml' },
      { rel: 'apple-touch-icon', href: `/eic-favicon-256.png?v=${DASHBOARD_FAVICON_VERSION}` },
    ] as { rel: string; href: string; type?: string; sizes?: string }[];

    document
      .querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]')
      .forEach((node) => node.remove());

    for (const icon of icons) {
      const link = document.createElement('link');
      link.rel = icon.rel;
      link.href = icon.href;
      if (icon.type) link.type = icon.type;
      if (icon.sizes) link.setAttribute('sizes', icon.sizes);
      document.head.appendChild(link);
    }
  }, []);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const syncSidebar = () => setSidebarOpen(desktop.matches);
    syncSidebar();
    desktop.addEventListener('change', syncSidebar);
    return () => desktop.removeEventListener('change', syncSidebar);
  }, []);

  // Sync active client when navigating — null means shared page (settings), keep current context
  useEffect(() => {
    const clientId = detectClientFromPath(pathname);
    if (clientId !== null) setActiveClient(clientId);
  }, [pathname]);

  useEffect(() => {
    async function checkUser() {
      try {
        // getSession() reads from the cookie — no network call.
        // The middleware already validated the session before this page loaded.
        const { data: { session } } = await supabase.auth.getSession();
        const user = session?.user;
        if (!user) { window.location.href = '/login'; return; }
        setUserEmail(user.email?.toLowerCase() ?? '');

        const { data } = await supabase
          .from('profiles')
          .select('role, client_access, full_name')
          .eq('id', user.id)
          .single();

        const fetchedProfile = data as Profile | null;
        if (!fetchedProfile) { window.location.href = '/login'; return; }
        if (!tenant.internalFeatures) {
          // Display only; every page, API and action re-checks on the server.
          const { data: rows } = await supabase
            .from('client_memberships')
            .select('client_id, access_level')
            .eq('user_id', user.id);
          const levels = partnerAccessMap(tenant, fetchedProfile.role, (rows ?? []) as unknown as ClientMembership[]);
          fetchedProfile.levels = Object.fromEntries(levels);
        }
        setProfile(fetchedProfile);

        const allowed = getAllowedClients(fetchedProfile);
        const currentClientId = detectClientFromPath(pathname);
        if (currentClientId !== null && !allowed.find((c) => c.id === currentClientId)) {
          // Full reload so the layout re-mounts at the correct URL.
          // router.replace() keeps the layout alive and setLoading(false) never fires.
          const isMaster = !tenant.internalFeatures && canManageTenantUsers(tenant, fetchedProfile.role);
          window.location.href = isMaster ? tenant.homePath : allowed[0]?.defaultHref ?? '/login';
          return;
        }

        if (currentClientId !== null) setActiveClient(currentClientId);
        setLoading(false);
      } catch {
        window.location.href = '/login';
      }
    }
    checkUser();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleClientSwitch(value: string) {
    const context = value as DashboardContext;
    if (context === activeClient) return;
    setActiveClient(context);
    const client = CLIENTS.find((c) => c.id === context)!;
    router.push(client.defaultHref);
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  const userInitials = getUserInitials(profile?.full_name, userEmail);

  if (loading) return (
    <div className="h-screen w-screen bg-brand-forest flex items-center justify-center">
       <div className="w-12 h-12 border-4 border-white/20 border-t-white rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F9FAFB] flex font-sans" data-pdf-shell="true">
      {/* Sidebar Overlay (Mobile) */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside 
        animate={{ width: sidebarOpen ? 280 : 0 }}
        data-pdf-hidden="true"
        className={cn(
          "bg-brand-forest text-white h-screen fixed inset-y-0 left-0 lg:sticky lg:inset-y-auto lg:top-0 z-50 overflow-hidden flex flex-col transition-all duration-300 shadow-2xl",
          !sidebarOpen && "lg:w-0"
        )}
      >
        <div className="h-20 flex items-center px-8 border-b border-white/10 shrink-0">
          {!tenant.internalFeatures ? (
            sidebarOpen ? <TenantWordmark tenant={tenant} className="h-8 w-auto" /> : null
          ) : sidebarOpen ? (
            <img src="/logo-white.svg" alt="EIC Agency" className="h-8 w-auto" />
          ) : (
            <img src="/eic-favicon.svg" alt="EIC" className="h-8 w-8" />
          )}
        </div>

        {/* Client switcher — only shown when user has access to 2+ visible reporting clients */}
        {(() => {
          const allowedClients = getAllowedClients(profile);
          const visibleDropdownClients = allowedClients.filter(
            (client) => !HIDDEN_REPORTING_DROPDOWN_CLIENT_IDS.has(client.id)
          );
          const activeClientIsVisible = visibleDropdownClients.some((client) => client.id === activeClient);

          return visibleDropdownClients.length > 1 && activeClientIsVisible ? (
            <div className="px-4 pt-6 pb-2 shrink-0">
              <p className="text-white/30 text-xs font-semibold uppercase tracking-widest px-2 mb-2">Client</p>
              <div className="relative">
                <select
                  value={activeClient}
                  onChange={(e) => handleClientSwitch(e.target.value)}
                  aria-label="Choose client or agency dashboard"
                  className="w-full appearance-none bg-white/10 text-white font-semibold text-sm rounded-xl px-4 py-2.5 pr-9 border border-white/10 focus:outline-none focus:ring-2 focus:ring-white/20 cursor-pointer"
                >
                  {visibleDropdownClients.map((client) => (
                    <option key={client.id} value={client.id} className="bg-brand-forest text-white">
                      {client.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/50 pointer-events-none" />
              </div>
            </div>
          ) : null;
        })()}

        <nav className="flex-1 py-4 px-4 space-y-1 overflow-y-auto">
          {!tenant.internalFeatures && canManageTenantUsers(tenant, profile?.role) && (
            <Link
              href={HOME_PATH}
              className={cn(
                "flex items-center gap-4 px-4 py-3.5 rounded-xl transition-all group font-medium",
                pathname === HOME_PATH || pathname === TEAM_PATH
                  ? "bg-brand-orange text-white shadow-lg shadow-brand-orange/20"
                  : "text-white/50 hover:text-white hover:bg-white/5"
              )}
            >
              <LayoutDashboard className={cn("w-5 h-5 transition-transform group-hover:scale-110", pathname === HOME_PATH || pathname === TEAM_PATH ? "text-white" : "text-white/40")} />
              <span className="whitespace-nowrap">Home</span>
            </Link>
          )}
          {!(!tenant.internalFeatures && (pathname === HOME_PATH || pathname === TEAM_PATH)) && [
            ...(CLIENTS.find((c) => c.id === activeClient) ?? CLIENTS[0]).links,
            ...(!tenant.internalFeatures && profile?.levels?.[activeClient] === 'admin'
              ? [{ name: 'Settings', href: clientSettingsPath(activeClient), icon: Settings }]
              : []),
          ]
            .filter((link) => {
              // Server-authorized visibility only; page/API repeat authorization.
              if ('creativeBuilderOnly' in link && link.creativeBuilderOnly && !creativeBuilderEnabled) return false;
              if ('agencyOnly' in link && link.agencyOnly) {
                return profile?.role === 'agency' || profile?.role === 'super_admin';
              }
              if (!('privateToFullName' in link)) return true;
              const needle = link.privateToFullName;
              return (profile?.full_name ?? '').toLowerCase().includes(needle) || userEmail.includes(needle);
            })
            .map((link) => (
            <Link
              key={link.name}
              href={link.href}
              className={cn(
                "flex items-center gap-4 px-4 py-3.5 rounded-xl transition-all group font-medium",
                pathname === link.href
                  ? "bg-brand-orange text-white shadow-lg shadow-brand-orange/20"
                  : "text-white/50 hover:text-white hover:bg-white/5"
              )}
            >
              <link.icon className={cn("w-5 h-5 transition-transform group-hover:scale-110", pathname === link.href ? "text-white" : "text-white/40")} />
              <span className="whitespace-nowrap">{link.name}</span>
            </Link>
          ))}
          {tenant.internalFeatures && <div className="pt-2 border-t border-white/10 mt-2">
            <Link
              href="/dashboard/settings"
              className={cn(
                "flex items-center gap-4 px-4 py-3.5 rounded-xl transition-all group font-medium",
                pathname === '/dashboard/settings'
                  ? "bg-brand-orange text-white shadow-lg shadow-brand-orange/20"
                  : "text-white/50 hover:text-white hover:bg-white/5"
              )}
            >
              <Settings className={cn("w-5 h-5 transition-transform group-hover:scale-110", pathname === '/dashboard/settings' ? "text-white" : "text-white/40")} />
              <span className="whitespace-nowrap">Settings</span>
            </Link>
          </div>}
        </nav>

        <div className="p-4 border-t border-white/10">
          <button 
            onClick={handleSignOut}
            className="w-full flex items-center gap-4 px-4 py-3.5 rounded-xl text-white/40 hover:text-white hover:bg-white/5 transition-all text-sm font-medium"
          >
            <LogOut className="w-5 h-5" />
            <span>Sign Out</span>
          </button>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main className="w-full flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-20 bg-white border-b border-gray-100 flex items-center justify-between px-4 sm:px-8 sticky top-0 z-40" data-pdf-hidden="true">
          <button
            type="button"
            aria-label={sidebarOpen ? 'Close dashboard navigation' : 'Open dashboard navigation'}
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 hover:bg-gray-50 rounded-lg transition-colors text-gray-500"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <div
            role="img"
            aria-label={`Signed in as ${profile?.full_name?.trim() || userEmail || `${tenant.agencyName} user`}`}
            title={profile?.full_name?.trim() || userEmail || `${tenant.agencyName} user`}
            className="h-10 w-10 rounded-full bg-brand-forest flex items-center justify-center text-white font-bold border-2 border-white shadow-md"
          >
            {userInitials}
          </div>
        </header>

        {/* Canvas */}
        <div className="flex-1 p-4 sm:p-8 bg-gray-50 overflow-y-auto" data-pdf-canvas="true">
          {children}
        </div>
      </main>

      {tenant.internalFeatures && <ChatPanel clientId={activeClient} />}
    </div>
  );
}
