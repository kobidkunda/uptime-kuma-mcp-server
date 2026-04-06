/**
 * MCP Server for Uptime Kuma
 * Implements the Model Context Protocol for Uptime Kuma monitoring
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ErrorCode,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";
import { UptimeKumaClient } from "./uptime-kuma-client.js";
import { UptimeKumaConfig } from "./types.js";

export class UptimeKumaMCPServer {
  private server: Server;
  private client: UptimeKumaClient | null = null;
  private config: UptimeKumaConfig;
  private connected = false;

  constructor() {
    // Get configuration from environment
    // Support JWT token auth (preferred) or username/password
    this.config = {
      url: process.env.UPTIME_KUMA_URL || "",
      username: process.env.UPTIME_KUMA_USERNAME || "",
      password: process.env.UPTIME_KUMA_PASSWORD || "",
      jwtToken: process.env.UPTIME_KUMA_JWT_TOKEN || "",
      twoFAToken: process.env.UPTIME_KUMA_2FA_TOKEN || "",
    };

    this.server = new Server(
      {
        name: "uptime-kuma-mcp-server",
        version: "1.0.0",
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupToolHandlers();
    this.setupErrorHandling();
  }

  /**
   * Set up error handling
   */
  private setupErrorHandling(): void {
    this.server.onerror = (error) => {
      console.error("[MCP Error]", error);
    };

    process.on("SIGINT", async () => {
      await this.cleanup();
      process.exit(0);
    });

    process.on("SIGTERM", async () => {
      await this.cleanup();
      process.exit(0);
    });
  }

  /**
   * Connect to Uptime Kuma
   */
  private async ensureConnection(): Promise<void> {
    if (this.connected && this.client?.isReady()) {
      return;
    }

    if (!this.config.url) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        "UPTIME_KUMA_URL environment variable is required"
      );
    }

    if (!this.config.username || !this.config.password) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        "UPTIME_KUMA_USERNAME and UPTIME_KUMA_PASSWORD environment variables are required"
      );
    }

    try {
      this.client = new UptimeKumaClient(this.config);
      await this.client.connect();
      this.connected = true;
      console.error(`[MCP] Connected to Uptime Kuma at ${this.config.url}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new McpError(
        ErrorCode.InternalError,
        `Failed to connect to Uptime Kuma: ${message}`
      );
    }
  }

  /**
   * Set up tool handlers
   */
  private setupToolHandlers(): void {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: "getStatus",
            description: "Get overall status summary of all monitors (up/down/pending counts)",
            inputSchema: {
              type: "object",
              properties: {},
            },
          },
          {
            name: "listMonitors",
            description: "List all monitors with their configuration and current status",
            inputSchema: {
              type: "object",
              properties: {
                includeInactive: {
                  type: "boolean",
                  description: "Include inactive/paused monitors",
                  default: false,
                },
              },
            },
          },
          {
            name: "getMonitorDetails",
            description: "Get detailed information about a specific monitor",
            inputSchema: {
              type: "object",
              properties: {
                monitorId: {
                  type: "number",
                  description: "Monitor ID",
                },
                monitorName: {
                  type: "string",
                  description: "Monitor name (alternative to monitorId)",
                },
              },
            },
          },
          {
            name: "getDownServices",
            description: "Get list of all currently down services",
            inputSchema: {
              type: "object",
              properties: {},
            },
          },
          {
            name: "getHeartbeats",
            description: "Get recent heartbeat/check history for a monitor",
            inputSchema: {
              type: "object",
              properties: {
                monitorId: {
                  type: "number",
                  description: "Monitor ID",
                },
                monitorName: {
                  type: "string",
                  description: "Monitor name (alternative to monitorId)",
                },
                limit: {
                  type: "number",
                  description: "Number of heartbeats to return (default: 10)",
                  default: 10,
                },
              },
            },
          },
          {
            name: "getMonitorUptime",
            description: "Get uptime statistics for a monitor",
            inputSchema: {
              type: "object",
              properties: {
                monitorId: {
                  type: "number",
                  description: "Monitor ID",
                },
                monitorName: {
                  type: "string",
                  description: "Monitor name (alternative to monitorId)",
                },
              },
            },
          },
          {
            name: "listNotifications",
            description: "List all configured notification channels",
            inputSchema: {
              type: "object",
              properties: {},
            },
          },
          {
            name: "listTags",
            description: "List all tags",
            inputSchema: {
              type: "object",
              properties: {},
            },
          },
          {
            name: "getMaintenanceWindows",
            description: "List all scheduled maintenance windows",
            inputSchema: {
              type: "object",
              properties: {},
            },
          },
          {
            name: "getStatusPages",
            description: "List all public status pages",
            inputSchema: {
              type: "object",
              properties: {},
            },
          },
          {
            name: "searchMonitors",
            description: "Search monitors by name or URL",
            inputSchema: {
              type: "object",
              properties: {
                query: {
                  type: "string",
                  description: "Search query string",
                },
              },
              required: ["query"],
            },
          },
        ],
      };
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      await this.ensureConnection();

      const { name, arguments: rawArgs } = request.params;
      // Cast args to a more usable type
      const args = rawArgs as Record<string, unknown> | undefined;

      try {
        switch (name) {
          case "getStatus": {
            const summary = await this.client!.getMonitorSummary();
            
            const text = [
              "# Uptime Kuma Status Summary",
              "",
              `**Total Monitors:** ${summary.total}`,
              `**UP:** ${summary.up} ✅`,
              `**DOWN:** ${summary.down} ❌`,
              `**PENDING:** ${summary.pending} ⏳`,
              `**PAUSED:** ${summary.paused} ⏸️`,
              "",
              summary.down > 0 ? "## Down Services:" : "",
              ...summary.monitors.map(m => `- **${m.name}**: ${m.url || m.path || 'N/A'}`),
            ].join("\n");

            return {
              content: [{ type: "text", text }],
            };
          }

          case "listMonitors": {
            const monitors = await this.client!.getMonitors();
            const includeInactive = args?.includeInactive === true;

            const filtered = includeInactive 
              ? monitors 
              : monitors.filter(m => m.active !== false);

            const text = [
              "# All Monitors",
              "",
              ...filtered.map(m => {
                const status = m.status === 1 ? "✅ UP" : 
                              m.status === 2 ? "❌ DOWN" : 
                              m.status === 3 ? "⏳ PENDING" : "⏸️ PAUSED";
                const uptime = m.uptime24 !== undefined ? ` (${m.uptime24}% 24h)` : "";
                return `- **${m.name}** (${m.type}): ${status}${uptime}\n  URL: ${m.url || m.path || 'N/A'}`;
              }),
            ].join("\n");

            return {
              content: [{ type: "text", text }],
            };
          }

          case "getMonitorDetails": {
            const monitorId = args?.monitorId as number | undefined;
            const monitorName = args?.monitorName as string | undefined;
            
            if (!monitorId && !monitorName) {
              throw new McpError(ErrorCode.InvalidParams, "monitorId or monitorName is required");
            }

            let monitor;
            if (monitorId) {
              monitor = await this.client!.getMonitor(monitorId);
            } else {
              const monitors = await this.client!.getMonitors();
              monitor = monitors.find(m => m.name === monitorName);
              if (!monitor) {
                throw new McpError(ErrorCode.InvalidParams, `Monitor "${monitorName}" not found`);
              }
            }

            const status = monitor.status === 1 ? "UP" : 
                          monitor.status === 2 ? "DOWN" : 
                          monitor.status === 3 ? "PENDING" : "PAUSED";

            const text = [
              `# Monitor: ${monitor.name}`,
              "",
              `- **Status:** ${status}`,
              `- **Type:** ${monitor.type}`,
              `- **URL:** ${monitor.url || monitor.path || 'N/A'}`,
              `- **Interval:** ${monitor.interval}s`,
              `- **Active:** ${monitor.active !== false ? 'Yes' : 'No'}`,
              monitor.uptime24 !== undefined ? `- **24h Uptime:** ${monitor.uptime24}%` : "",
              monitor.uptime7d !== undefined ? `- **7d Uptime:** ${monitor.uptime7d}%` : "",
              monitor.uptime30d !== undefined ? `- **30d Uptime:** ${monitor.uptime30d}%` : "",
              "",
              "## Raw Data",
              "",
              "```json",
              JSON.stringify(monitor, null, 2),
              "```",
            ].filter(Boolean).join("\n");

            return {
              content: [{ type: "text", text }],
            };
          }

          case "getDownServices": {
            const monitors = await this.client!.getMonitors();
            const down = monitors.filter(m => m.active && m.status === 2);

            if (down.length === 0) {
              return {
                content: [{ type: "text", text: "# Down Services\n\n✅ All services are UP!" }],
              };
            }

            const text = [
              `# Down Services (${down.length})`,
              "",
              ...down.map(m => {
                const uptime = m.uptime24 !== undefined ? `\n  24h Uptime: ${m.uptime24}%` : "";
                return `- **${m.name}** ❌\n  URL: ${m.url || m.path || 'N/A'}${uptime}`;
              }),
            ].join("\n");

            return {
              content: [{ type: "text", text }],
            };
          }

          case "getHeartbeats": {
            const hbMonitorId = args?.monitorId as number | undefined;
            const hbMonitorName = args?.monitorName as string | undefined;
            
            if (!hbMonitorId && !hbMonitorName) {
              throw new McpError(ErrorCode.InvalidParams, "monitorId or monitorName is required");
            }

            let finalMonitorId = hbMonitorId;
            if (!finalMonitorId && hbMonitorName) {
              const monitors = await this.client!.getMonitors();
              const monitor = monitors.find(m => m.name === hbMonitorName);
              if (!monitor) {
                throw new McpError(ErrorCode.InvalidParams, `Monitor "${hbMonitorName}" not found`);
              }
              finalMonitorId = monitor.id;
            }

            const limit = (args?.limit as number) || 10;
            const heartbeats = await this.client!.getHeartbeats(finalMonitorId!, limit);

            const text = [
              `# Heartbeats for Monitor ${finalMonitorId}`,
              "",
              "| Time | Status | Ping | Message |",
              "|------|--------|------|---------|",
              ...heartbeats.slice(0, limit).map(h => {
                const status = h.status === 1 ? "✅ UP" : "❌ DOWN";
                const time = new Date(h.time).toLocaleString();
                return `| ${time} | ${status} | ${h.ping}ms | ${h.msg || '-'} |`;
              }),
            ].join("\n");

            return {
              content: [{ type: "text", text }],
            };
          }

          case "getMonitorUptime": {
            const uptimeMonitorId = args?.monitorId as number | undefined;
            const uptimeMonitorName = args?.monitorName as string | undefined;
            
            if (!uptimeMonitorId && !uptimeMonitorName) {
              throw new McpError(ErrorCode.InvalidParams, "monitorId or monitorName is required");
            }

            let monitor;
            if (uptimeMonitorId) {
              monitor = await this.client!.getMonitor(uptimeMonitorId);
            } else {
              const monitors = await this.client!.getMonitors();
              monitor = monitors.find(m => m.name === uptimeMonitorName);
              if (!monitor) {
                throw new McpError(ErrorCode.InvalidParams, `Monitor "${uptimeMonitorName}" not found`);
              }
            }

            const text = [
              `# Uptime Stats: ${monitor.name}`,
              "",
              monitor.uptime24 !== undefined ? `- **24 hours:** ${monitor.uptime24}%` : "",
              monitor.uptime7d !== undefined ? `- **7 days:** ${monitor.uptime7d}%` : "",
              monitor.uptime30d !== undefined ? `- **30 days:** ${monitor.uptime30d}%` : "",
              monitor.uptime !== undefined ? `- **Overall:** ${monitor.uptime}%` : "",
              "",
              "Current status:",
              monitor.status === 1 ? "✅ UP" : 
              monitor.status === 2 ? "❌ DOWN" : 
              monitor.status === 3 ? "⏳ PENDING" : "⏸️ PAUSED",
            ].filter(Boolean).join("\n");

            return {
              content: [{ type: "text", text }],
            };
          }

          case "listNotifications": {
            const notifications = await this.client!.getNotifications();

            const text = [
              "# Notification Channels",
              "",
              ...notifications.map(n => 
                `- **${n.name}** (${n.type})${n.active ? ' ✅ Active' : ' ⏸️ Inactive'}`
              ),
            ].join("\n");

            return {
              content: [{ type: "text", text }],
            };
          }

          case "listTags": {
            const tags = await this.client!.getTags();

            const text = [
              "# Tags",
              "",
              ...tags.map(t => `- **${t.name}** (${t.color})`),
            ].join("\n");

            return {
              content: [{ type: "text", text }],
            };
          }

          case "getMaintenanceWindows": {
            const windows = await this.client!.getMaintenanceWindows();

            const text = [
              "# Maintenance Windows",
              "",
              ...windows.map(w => [
                `## ${w.title}`,
                `- **Description:** ${w.description || 'N/A'}`,
                `- **Start:** ${new Date(w.start).toLocaleString()}`,
                `- **End:** ${new Date(w.end).toLocaleString()}`,
                `- **Active:** ${w.active ? 'Yes' : 'No'}`,
                `- **Monitors:** ${w.monitors.join(', ') || 'All'}`,
                "",
              ].join("\n")),
            ].join("\n");

            return {
              content: [{ type: "text", text }],
            };
          }

          case "getStatusPages": {
            const pages = await this.client!.getStatusPages();

            const text = [
              "# Status Pages",
              "",
              ...pages.map(p => 
                `- **${p.title}** (${p.slug})${p.published ? ' ✅ Published' : ' ⏸️ Draft'}`
              ),
            ].join("\n");

            return {
              content: [{ type: "text", text }],
            };
          }

          case "searchMonitors": {
            const query = args?.query as string | undefined;
            if (!query) {
              throw new McpError(ErrorCode.InvalidParams, "query is required");
            }

            const queryLower = query.toLowerCase();
            const monitors = await this.client!.getMonitors();
            const matches = monitors.filter(m => 
              m.name.toLowerCase().includes(queryLower) ||
              (m.url && m.url.toLowerCase().includes(queryLower)) ||
              (m.path && m.path.toLowerCase().includes(queryLower))
            );

            const text = [
              `# Search Results for "${query}"`,
              "",
              `Found ${matches.length} monitor(s):`,
              "",
              ...matches.map(m => {
                const status = m.status === 1 ? "✅" : m.status === 2 ? "❌" : "⏸️";
                return `- ${status} **${m.name}** (${m.type}): ${m.url || m.path || 'N/A'}`;
              }),
            ].join("\n");

            return {
              content: [{ type: "text", text }],
            };
          }

          default:
            throw new McpError(
              ErrorCode.MethodNotFound,
              `Unknown tool: ${name}`
            );
        }
      } catch (error) {
        if (error instanceof McpError) {
          throw error;
        }
        const message = error instanceof Error ? error.message : String(error);
        return {
          content: [{ type: "text", text: `Error: ${message}` }],
          isError: true,
        };
      }
    });
  }

  /**
   * Cleanup and disconnect
   */
  private async cleanup(): Promise<void> {
    if (this.client) {
      this.client.disconnect();
      this.client = null;
      this.connected = false;
    }
    await this.server.close();
  }

  /**
   * Start the server
   */
  async run(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error("Uptime Kuma MCP Server running on stdio");
  }
}
