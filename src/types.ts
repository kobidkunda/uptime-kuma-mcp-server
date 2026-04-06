// Types for Uptime Kuma MCP Server

export interface UptimeKumaConfig {
  url: string;
  username: string;
  password: string;
  jwtToken?: string;      // Preferred for 2FA users
  twoFAToken?: string;   // Optional 2FA code for password auth
}

export interface Monitor {
  id: number;
  name: string;
  url?: string;
  path?: string;
  type: string;
  interval: number;
  active: boolean;
  status: number; // 0=PAUSED, 1=UP, 2=DOWN, 3=PENDING
  uptime?: number;
  uptime24?: number;
  uptime7d?: number;
  uptime30d?: number;
  heartbeat?: Heartbeat[];
}

export interface Heartbeat {
  id: number;
  monitorID: number;
  status: number;
  time: string;
  msg: string;
  ping: number;
}

export interface Notification {
  id: number;
  name: string;
  type: string;
  active: boolean;
  config: Record<string, unknown>;
}

export interface Tag {
  id: number;
  name: string;
  color: string;
}

export interface MaintenanceWindow {
  id: number;
  title: string;
  description?: string;
  start: string;
  end: string;
  monitors: number[];
  active: boolean;
}

export interface StatusPage {
  id: number;
  slug: string;
  title: string;
  description?: string;
  published: boolean;
}

// MCP Tool response types
export interface ToolResponse {
  content: Array<{
    type: "text" | "image" | "resource";
    text?: string;
    data?: string;
    mimeType?: string;
  }>;
  isError?: boolean;
}
