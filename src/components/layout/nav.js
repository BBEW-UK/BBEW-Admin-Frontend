import {
  BarChart3,
  BookOpenText,
  Boxes,
  ClipboardCheck,
  CreditCard,
  FileMinus,
  FileText,
  FileUp,
  FolderTree,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  Megaphone,
  Newspaper,
  Package,
  PanelsTopLeft,
  Palette,
  Receipt,
  RotateCcw,
  ScrollText,
  Settings,
  Tags,
  ShieldCheck,
  ShoppingBasket,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  Undo2,
  UserCog,
  UserRound,
  Users,
} from 'lucide-react';

import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { useResource } from '@/lib/hooks/useResource';
import { tradeApplicationsService } from '@/lib/services/tradeApplications';

/**
 * Navigation. `mobile: true` items appear in the bottom bar (max 4; the 5th slot is
 * "More", which opens the drawer listing everything). `section` groups the items in the
 * sidebar and drawer, in the order of NAV_SECTIONS (the groups follow the Stitch
 * designs' sidebar).
 *
 * `permission` hides an item from users without it (GET /admin/me/access). Items without
 * one belong to modules the backend hasn't built yet, so it defines no permission for
 * them. The server still enforces access; this is UX only.
 */
export const NAV_SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'customers', label: 'Customer management' },
  { id: 'sales', label: 'Sales' },
  { id: 'catalogue', label: 'Catalogue & inventory' },
  { id: 'finance', label: 'Finance' },
  { id: 'content', label: 'Content' },
  { id: 'support', label: 'Support' },
  { id: 'operations', label: 'Operations' },
  { id: 'administration', label: 'Administration' },
  { id: 'system', label: 'System' },
];

export const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, mobile: true, section: 'overview' },

  { href: '/customers', label: 'Customers', icon: Users, section: 'customers', permission: PERMISSIONS.CUSTOMERS_VIEW },
  {
    href: '/trade-applications',
    label: 'Trade applications',
    icon: ClipboardCheck,
    section: 'customers',
    permission: PERMISSIONS.TRADE_APPLICATIONS_VIEW,
  },
  { href: '/guests', label: 'Guests', icon: UserRound, section: 'customers' },
  { href: '/pricing', label: 'Pricing & discounts', shortLabel: 'Pricing', icon: Tags, section: 'customers', permission: PERMISSIONS.PRICING_VIEW },

  { href: '/orders', label: 'Orders', icon: ShoppingCart, mobile: true, section: 'sales', permission: PERMISSIONS.ORDERS_VIEW },
  { href: '/quotations', label: 'Quotations', icon: ScrollText, section: 'sales', permission: PERMISSIONS.QUOTES_VIEW },
  { href: '/baskets', label: 'Baskets', icon: ShoppingBasket, section: 'sales', permission: PERMISSIONS.CARTS_VIEW },
  { href: '/returns', label: 'Returns', icon: Undo2, section: 'sales' },
  { href: '/orders/collection', label: 'Click & Collect', icon: Store, section: 'sales', permission: PERMISSIONS.ORDERS_VIEW },

  {
    href: '/products',
    label: 'Products',
    icon: Package,
    mobile: true,
    section: 'catalogue',
    permission: PERMISSIONS.CATALOGUE_VIEW,
  },
  { href: '/categories', label: 'Categories', icon: FolderTree, section: 'catalogue', permission: PERMISSIONS.CATALOGUE_VIEW },
  { href: '/inventory', label: 'Inventory', icon: Boxes, section: 'catalogue', permission: PERMISSIONS.INVENTORY_VIEW },
  {
    href: '/catalogue-setup',
    label: 'Catalogue setup',
    shortLabel: 'Setup',
    icon: SlidersHorizontal,
    section: 'catalogue',
    permission: PERMISSIONS.CATALOGUE_VIEW,
  },
  { href: '/imports', label: 'Imports', icon: FileUp, section: 'catalogue', permission: PERMISSIONS.CATALOGUE_VIEW },

  { href: '/invoices', label: 'Invoices', icon: FileText, section: 'finance', permission: PERMISSIONS.INVOICES_VIEW },
  { href: '/payments', label: 'Payments', icon: CreditCard, section: 'finance', permission: PERMISSIONS.PAYMENTS_VIEW },
  { href: '/refunds', label: 'Refunds', icon: RotateCcw, section: 'finance', permission: PERMISSIONS.PAYMENTS_VIEW },
  { href: '/credit-notes', label: 'Credit notes', icon: FileMinus, section: 'finance', permission: PERMISSIONS.INVOICES_VIEW },
  { href: '/revenue', label: 'Revenue', icon: BarChart3, section: 'finance' },

  { href: '/cms', label: 'Website content', shortLabel: 'CMS', icon: PanelsTopLeft, section: 'content' },
  { href: '/blog', label: 'Blogs', icon: BookOpenText, section: 'content' },
  { href: '/news', label: 'News', icon: Newspaper, section: 'content' },
  { href: '/campaigns', label: 'Email campaigns', shortLabel: 'Campaigns', icon: Megaphone, section: 'content' },

  { href: '/support', label: 'Support & tickets', shortLabel: 'Support', icon: LifeBuoy, section: 'support' },

  {
    href: '/approvals',
    label: 'Approval queue',
    shortLabel: 'Queue',
    icon: ListChecks,
    mobile: true,
    section: 'operations',
    permission: PERMISSIONS.APPROVALS_VIEW,
  },

  { href: '/staff', label: 'Staff', icon: UserCog, section: 'administration', permission: PERMISSIONS.STAFF_VIEW },
  {
    href: '/roles',
    label: 'Roles & permissions',
    shortLabel: 'Roles',
    icon: KeyRound,
    section: 'administration',
    permission: PERMISSIONS.ROLES_VIEW,
  },
  { href: '/access-requests', label: 'Access & governance', shortLabel: 'Access', icon: ShieldCheck, section: 'administration' },
  { href: '/audit-logs', label: 'Audit & security', icon: Receipt, section: 'administration' },
];

export const SECONDARY_NAV_ITEMS = [
  { href: '/settings', label: 'Settings', icon: Settings, section: 'system' },
  { href: '/ui-kit', label: 'UI kit', icon: Palette, section: 'system' },
];

const ALL_ITEMS = [...NAV_ITEMS, ...SECONDARY_NAV_ITEMS];

/**
 * The sections with the items this user may open, in display order. Empty sections are
 * left out.
 * @param {(permission: string | undefined) => boolean} can  from useAuth()
 */
export function navGroups(can) {
  return NAV_SECTIONS.map((section) => ({
    ...section,
    items: ALL_ITEMS.filter((item) => item.section === section.id && can(item.permission)),
  })).filter((group) => group.items.length > 0);
}

/**
 * `can` for navigation: items with a permission stay hidden until the session and access
 * have loaded, so a permitted item appears rather than a forbidden one disappearing.
 * Client components only.
 */
export function useNavCan() {
  const { status, can } = useAuth();
  return (permission) => !permission || (status === 'authenticated' && can(permission));
}

/** Nav groups for the signed-in user. Client components only. */
export function useNavGroups() {
  return navGroups(useNavCan());
}

/**
 * Work waiting per nav item, by href (the yellow count in the sidebar). Re-read on
 * navigation.
 */
export function useNavCounts(pathname) {
  const allowed = useNavCan()(PERMISSIONS.TRADE_APPLICATIONS_VIEW);
  const { data } = useResource(() => (allowed ? tradeApplicationsService.pendingCount() : Promise.resolve(null)), [pathname, allowed]);
  return { '/trade-applications': data ?? undefined };
}

const isWithin = (pathname, href) => pathname === href || pathname.startsWith(`${href}/`);

/** One item is active at a time: on /orders/collection that is Click & Collect, not Orders. */
export function isActive(pathname, href) {
  return isWithin(pathname, href) && !ALL_ITEMS.some((item) => item.href.length > href.length && isWithin(pathname, item.href));
}

/** The nav item for the current page (used by the breadcrumb), or undefined. */
export function findNavItem(pathname) {
  return ALL_ITEMS.find((item) => isActive(pathname, item.href));
}
