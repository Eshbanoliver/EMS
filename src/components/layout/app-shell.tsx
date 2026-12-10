"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  CheckSquare,
  CalendarCheck,
  UserCog,
  Calculator,
  Banknote,
  Briefcase,
  ShoppingBag,
  MessageSquareHeart,
  Activity,
  BarChart3,
  Settings,
  TrendingUp,
  CalendarDays,
  Clock,
  Headset,
  FileText,
  User,
  Contact,
  PhoneCall,
  BellRing,
  LineChart,
  UserCheck,
  LifeBuoy,
  Receipt,
  Bell,
  Search,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  Building2,
} from "lucide-react";
import type { SessionPayload } from "@/lib/auth/session";
import { getNavForRole } from "@/lib/navigation";
import { useTheme } from "./theme-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Users,
  CheckSquare,
  CalendarCheck,
  UserCog,
  Calculator,
  Banknote,
  Briefcase,
  ShoppingBag,
  MessageSquareHeart,
  Activity,
  BarChart3,
  Settings,
  TrendingUp,
  CalendarDays,
  Clock,
  Headset,
  FileText,
  User,
  Contact,
  PhoneCall,
  BellRing,
  LineChart,
  UserCheck,
  LifeBuoy,
  Receipt,
};

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  link?: string | null;
  isRead: boolean;
  createdAt: string;
}

interface SearchResult {
  type: string;
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export function AppShell({
  session,
  children,
}: {
  session: SessionPayload;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);

  const navItems = useMemo(() => getNavForRole(session.roleCode), [session.roleCode]);

  const breadcrumbs = useMemo(() => {
    const parts = pathname.split("/").filter(Boolean);
    return parts.map((segment, index) => ({
      label: segment
        .split("-")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" "),
      href: "/" + parts.slice(0, index + 1).join("/"),
    }));
  }, [pathname]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    let active = true;
    const loadNotifs = async () => {
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (active) {
          setNotifications(data.notifications || []);
          setUnreadCount(data.unreadCount || 0);
        }
      } catch {
        // Ignore transient network errors
      }
    };
    loadNotifs();

    // Near real-time updates via Server-Sent Events
    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource("/api/notifications/stream");
      eventSource.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (active && payload.notifications) {
            setNotifications(payload.notifications);
            setUnreadCount(payload.unreadCount || 0);
          }
        } catch {
          // Ignore malformed event
        }
      };
    } catch {
      // Fallback handled by interval
    }

    const fallbackTimer = setInterval(loadNotifs, 30000);
    return () => {
      active = false;
      eventSource?.close();
      clearInterval(fallbackTimer);
    };
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data.results || []);
        }
      } catch {
        setSearchResults([]);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, searchOpen]);

  const markAllRead = async () => {
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      toast.error("Failed to update notifications");
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Signed out");
    router.push("/login");
    router.refresh();
  };

  const renderNavLinks = (isCollapsed: boolean) => (
    <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1">
      {navItems.map((item) => {
        const Icon = ICON_MAP[item.icon] || LayoutDashboard;
        const isRootRole =
          item.href.split("/").filter(Boolean).length === 1;
        const isActive = isRootRole
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(item.href + "/");

        return (
          <Link
            key={item.href}
            href={item.href}
            title={isCollapsed ? item.label : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
              isCollapsed && "justify-center px-2"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!isCollapsed && <span className="truncate">{item.label}</span>}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col border-r bg-card transition-all duration-200 shrink-0 sticky top-0 h-screen",
          collapsed ? "w-16" : "w-64"
        )}
      >
        <div className="h-14 flex items-center justify-between px-3.5 border-b">
          <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
            <div className="h-8 w-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0">
              <Building2 className="h-4 w-4" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="font-bold text-sm tracking-tight truncate">
                  EMS Enterprise
                </p>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground truncate">
                  {session.roleCode.replace("_", " ")}
                </p>
              </div>
            )}
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed((c) => !c)}
            aria-label="Toggle sidebar"
            className="h-8 w-8 shrink-0"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </Button>
        </div>
        {renderNavLinks(collapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-card border-r flex flex-col h-full">
            <div className="h-14 flex items-center justify-between px-4 border-b">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
                  <Building2 className="h-4 w-4" />
                </div>
                <span className="font-bold text-sm">EMS Enterprise</span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            {renderNavLinks(false)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b bg-card/95 backdrop-blur-xs sticky top-0 z-30 flex items-center justify-between px-4 lg:px-6 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden shrink-0"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <nav
              aria-label="Breadcrumb"
              className="hidden sm:flex items-center gap-1.5 text-sm text-muted-foreground truncate"
            >
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.href}>
                  {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
                  <Link
                    href={crumb.href}
                    className={cn(
                      "truncate hover:text-foreground transition-colors",
                      idx === breadcrumbs.length - 1 &&
                        "text-foreground font-semibold"
                    )}
                  >
                    {crumb.label}
                  </Link>
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Search */}
            <div className="relative">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSearchOpen((o) => !o)}
                className="gap-2 text-muted-foreground"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden md:inline text-xs">Search...</span>
              </Button>
              {searchOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border bg-popover p-3 shadow-lg z-50">
                  <div className="flex items-center gap-2">
                    <Input
                      autoFocus
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search employees, tasks, clients, leads..."
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setSearchOpen(false)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="mt-2 max-h-64 overflow-y-auto space-y-1">
                    {searchQuery.trim().length < 2 ? (
                      <p className="text-xs text-muted-foreground p-2">
                        Type at least 2 characters to search.
                      </p>
                    ) : searchResults.length === 0 ? (
                      <p className="text-xs text-muted-foreground p-2">
                        No matching records found.
                      </p>
                    ) : (
                      searchResults.map((r) => (
                        <Link
                          key={`${r.type}-${r.id}`}
                          href={r.href}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center justify-between rounded-md px-2.5 py-2 hover:bg-muted text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-medium truncate">{r.title}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {r.subtitle}
                            </p>
                          </div>
                          <Badge variant="outline" className="ml-2 shrink-0">
                            {r.type}
                          </Badge>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            {/* Notifications */}
            <div className="relative">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground flex items-center justify-center">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border bg-popover p-3 shadow-lg z-50">
                  <div className="flex items-center justify-between pb-2 border-b">
                    <span className="font-semibold text-sm">Notifications</span>
                    {unreadCount > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={markAllRead}
                      >
                        Mark all read
                      </Button>
                    )}
                  </div>
                  <div className="mt-2 max-h-72 overflow-y-auto space-y-2">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-4 text-center">
                        You are all caught up.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={cn(
                            "rounded-lg p-2.5 text-xs border",
                            !n.isRead && "bg-accent/50 border-primary/20"
                          )}
                        >
                          <p className="font-semibold">{n.title}</p>
                          <p className="text-muted-foreground mt-0.5">
                            {n.message}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile & Logout */}
            <div className="flex items-center gap-2 pl-2 border-l">
              <div className="hidden md:block text-right leading-tight">
                <p className="text-xs font-semibold truncate max-w-[140px]">
                  {session.fullName}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {session.roleCode.replace("_", " ")}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="gap-1.5"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </Button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
