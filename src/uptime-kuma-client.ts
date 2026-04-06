/**
 * Uptime Kuma Socket.IO Client
 * Handles connection and authentication with Uptime Kuma server
 */

import { io, Socket } from "socket.io-client";
import { UptimeKumaConfig, Monitor, Heartbeat, Notification, Tag, MaintenanceWindow, StatusPage } from "./types.js";

export class UptimeKumaClient {
  private socket: Socket | null = null;
  private config: UptimeKumaConfig;
  private authenticated = false;
  private pendingRequests = new Map<string, { resolve: Function; reject: Function }>();

  constructor(config: UptimeKumaConfig) {
    this.config = config;
  }

  /**
   * Connect to Uptime Kuma server
   * Uses ACK callback pattern for login (not event-based)
   */
  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Connection timeout"));
      }, 15000);

      this.socket = io(this.config.url, {
        transports: ["websocket", "polling"],
        timeout: 10000,
        reconnection: false,
      });

      this.socket.on("connect", () => {
        console.error(`[UptimeKuma] Connected to ${this.config.url}`);
        this.attemptLogin(resolve, reject, timeout);
      });

      this.socket.on("connect_error", (err) => {
        clearTimeout(timeout);
        reject(new Error(`Connection error: ${err.message}`));
      });

      this.socket.on("disconnect", (reason) => {
        console.error(`[UptimeKuma] Disconnected: ${reason}`);
      });

      // Set up response handlers for various events
      this.setupResponseHandlers();
    });
  }

  /**
   * Attempt login with credentials using ACK callback
   * Uptime Kuma returns login result via callback, not event
   */
  private attemptLogin(resolve: Function, reject: Function, timeout: NodeJS.Timeout): void {
    if (!this.socket) {
      reject(new Error("Socket not connected"));
      return;
    }

    // Support JWT token auth (preferred for 2FA users)
    // Or username/password with optional 2FA token
    const loginData = this.config.jwtToken
      ? { token: this.config.jwtToken }
      : {
          username: this.config.username,
          password: this.config.password,
          token: this.config.twoFAToken || "",
        };

    console.error(`[UptimeKuma] Sending login with ${this.config.jwtToken ? 'JWT token' : 'username/password'}...`);

    // Use ACK callback pattern - Uptime Kuma returns login result this way
    this.socket.emit("login", loginData, (res: any) => {
      clearTimeout(timeout);
      console.error(`[UptimeKuma] Login ACK response:`, res);

      if (res?.ok === true || res === true) {
        this.authenticated = true;
        console.error("[UptimeKuma] Authenticated successfully");
        resolve();
      } else {
        const errorMsg = res?.msg || JSON.stringify(res);
        reject(new Error(`Login failed: ${errorMsg}`));
      }
    });
  }

  /**
   * Set up handlers for various response events
   */
  private setupResponseHandlers(): void {
    if (!this.socket) return;

    // Monitor list
    this.socket.on("monitorList", (data: Monitor[]) => {
      this.resolveRequest("monitorList", data);
    });

    // Monitor details
    this.socket.on("monitor", (data: Monitor) => {
      this.resolveRequest("monitor", data);
    });

    // Heartbeat list
    this.socket.on("heartbeatList", (data: Heartbeat[]) => {
      this.resolveRequest("heartbeatList", data);
    });

    // Important heartbeats
    this.socket.on("importantHeartbeatList", (data: Heartbeat[]) => {
      this.resolveRequest("importantHeartbeatList", data);
    });

    // Notification list
    this.socket.on("notificationList", (data: Notification[]) => {
      this.resolveRequest("notificationList", data);
    });

    // Tag list
    this.socket.on("tagList", (data: Tag[]) => {
      this.resolveRequest("tagList", data);
    });

    // Maintenance list
    this.socket.on("maintenanceList", (data: MaintenanceWindow[]) => {
      this.resolveRequest("maintenanceList", data);
    });

    // Status page list
    this.socket.on("statusPageList", (data: StatusPage[]) => {
      this.resolveRequest("statusPageList", data);
    });

    // Error handling
    this.socket.on("error", (err: any) => {
      console.error("[UptimeKuma] Socket error:", err);
    });
  }

  /**
   * Resolve a pending request
   */
  private resolveRequest(event: string, data: any): void {
    for (const [reqKey, { resolve }] of this.pendingRequests.entries()) {
      if (reqKey.startsWith(event)) {
        resolve(data);
        this.pendingRequests.delete(reqKey);
        return;
      }
    }
  }

  /**
   * Wait for an event with timeout
   */
  private waitForEvent<T>(event: string, timeout = 10000): Promise<T> {
    return new Promise((resolve, reject) => {
      const key = `${event}:${Date.now()}`;

      const timer = setTimeout(() => {
        this.pendingRequests.delete(key);
        reject(new Error(`Timeout waiting for ${event}`));
      }, timeout);

      this.pendingRequests.set(key, {
        resolve: (data: T) => {
          clearTimeout(timer);
          resolve(data);
        },
        reject: (err: Error) => {
          clearTimeout(timer);
          reject(err);
        },
      });
    });
  }

  /**
   * Check if connected and authenticated
   */
  isReady(): boolean {
    return this.socket?.connected === true && this.authenticated;
  }

  /**
   * Get all monitors
   * Note: Uptime Kuma returns a dict keyed by ID, convert to array
   */
  async getMonitors(): Promise<Monitor[]> {
    if (!this.isReady()) throw new Error("Not connected");
    this.socket!.emit("getMonitorList");
    const data = await this.waitForEvent<Record<string, Monitor> | Monitor[]>("monitorList");
    // Convert dict to array if needed
    if (Array.isArray(data)) {
      return data;
    }
    // Data is a dict keyed by ID strings
    return Object.values(data);
  }

  /**
   * Get monitor by ID
   */
  async getMonitor(monitorId: number): Promise<Monitor> {
    if (!this.isReady()) throw new Error("Not connected");
    this.socket!.emit("getMonitor", monitorId);
    return this.waitForEvent<Monitor>("monitor");
  }

  /**
   * Get heartbeats for a monitor
   */
  async getHeartbeats(monitorId: number, limit = 50): Promise<Heartbeat[]> {
    if (!this.isReady()) throw new Error("Not connected");
    this.socket!.emit("getHeartbeatList", monitorId, limit);
    return this.waitForEvent<Heartbeat[]>("heartbeatList");
  }

  /**
   * Get important heartbeats (failures)
   */
  async getImportantHeartbeats(monitorId: number): Promise<Heartbeat[]> {
    if (!this.isReady()) throw new Error("Not connected");
    this.socket!.emit("getImportantHeartbeatList", monitorId);
    return this.waitForEvent<Heartbeat[]>("importantHeartbeatList");
  }

  /**
   * Get all notifications
   */
  async getNotifications(): Promise<Notification[]> {
    if (!this.isReady()) throw new Error("Not connected");
    this.socket!.emit("getNotificationList");
    return this.waitForEvent<Notification[]>("notificationList");
  }

  /**
   * Get all tags
   */
  async getTags(): Promise<Tag[]> {
    if (!this.isReady()) throw new Error("Not connected");
    this.socket!.emit("getTagList");
    return this.waitForEvent<Tag[]>("tagList");
  }

  /**
   * Get all maintenance windows
   */
  async getMaintenanceWindows(): Promise<MaintenanceWindow[]> {
    if (!this.isReady()) throw new Error("Not connected");
    this.socket!.emit("getMaintenanceList");
    return this.waitForEvent<MaintenanceWindow[]>("maintenanceList");
  }

  /**
   * Get all status pages
   */
  async getStatusPages(): Promise<StatusPage[]> {
    if (!this.isReady()) throw new Error("Not connected");
    this.socket!.emit("getStatusPageList");
    return this.waitForEvent<StatusPage[]>("statusPageList");
  }

  /**
   * Get summary of all monitor statuses
   */
  async getMonitorSummary(): Promise<{ up: number; down: number; pending: number; paused: number; total: number; monitors: Monitor[] }> {
    const monitors = await this.getMonitors();
    const up = monitors.filter(m => m.active && m.status === 1).length;
    const down = monitors.filter(m => m.active && m.status === 2).length;
    const pending = monitors.filter(m => m.active && m.status === 3).length;
    const paused = monitors.filter(m => !m.active || m.status === 0).length;

    return {
      up,
      down,
      pending,
      paused,
      total: monitors.length,
      monitors: monitors.filter(m => m.status === 2),
    };
  }

  /**
   * Disconnect from server
   */
  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.authenticated = false;
    }
  }
}
