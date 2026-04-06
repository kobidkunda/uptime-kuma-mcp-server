#!/usr/bin/env node

/**
 * Uptime Kuma MCP Server
 * Entry point
 */

import { UptimeKumaMCPServer } from "./server.js";

const server = new UptimeKumaMCPServer();
server.run().catch(console.error);
