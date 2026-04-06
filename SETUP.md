# Uptime Kuma MCP Server - Setup Guide

## Quick Start

### 1. Build the Server

```bash
cd /root/biolastic-vm-deploy/uptime-kuma-mcp-server
npm install
npm run build
```

### 2. Set Environment Variables

```bash
export UPTIME_KUMA_URL="http://192.168.88.96:6754"
export UPTIME_KUMA_USERNAME="biolastic"
export UPTIME_KUMA_PASSWORD="Kobid@1993"
```

Or create a `.env` file:

```env
UPTIME_KUMA_URL=http://192.168.88.96:6754
UPTIME_KUMA_USERNAME=biolastic
UPTIME_KUMA_PASSWORD=Kobid@1993
```

### 3. Test the Server

```bash
node dist/index.js
```

In another terminal:

```bash
# Initialize
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}' | node dist/index.js

# Get status
echo '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"getStatus","arguments":{}}}' | node dist/index.js
```

## Hermes Agent Configuration

Add to `~/.config/hermes/mcp/mcp-config.yaml`:

```yaml
servers:
  uptime-kuma:
    command: node
    args:
      - /root/biolastic-vm-deploy/uptime-kuma-mcp-server/dist/index.js
    env:
      UPTIME_KUMA_URL: http://192.168.88.96:6754
      UPTIME_KUMA_USERNAME: biolastic
      UPTIME_KUMA_PASSWORD: Kobid@1993
    description: "Uptime Kuma monitoring server"
```

## Claude Desktop Configuration

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "uptime-kuma": {
      "command": "node",
      "args": [
        "/root/biolastic-vm-deploy/uptime-kuma-mcp-server/dist/index.js"
      ],
      "env": {
        "UPTIME_KUMA_URL": "http://192.168.88.96:6754",
        "UPTIME_KUMA_USERNAME": "biolastic",
        "UPTIME_KUMA_PASSWORD": "Kobid@1993"
      }
    }
  }
}
```

## Cline Configuration

Add to Cline MCP settings:

```json
{
  "mcpServers": {
    "uptime-kuma": {
      "command": "node",
      "args": ["/root/biolastic-vm-deploy/uptime-kuma-mcp-server/dist/index.js"],
      "env": {
        "UPTIME_KUMA_URL": "http://192.168.88.96:6754",
        "UPTIME_KUMA_USERNAME": "biolastic",
        "UPTIME_KUMA_PASSWORD": "Kobid@1993"
      },
      "disabled": false,
      "autoApprove": []
    }
  }
}
```

## Available Tools

| Tool | Description |
|------|-------------|
| `getStatus` | Get overall status summary |
| `listMonitors` | List all monitors |
| `getMonitorDetails` | Get details for a specific monitor |
| `getDownServices` | Get list of down services |
| `getHeartbeats` | Get heartbeat history for a monitor |
| `getMonitorUptime` | Get uptime statistics |
| `listNotifications` | List notification channels |
| `listTags` | List tags |
| `getMaintenanceWindows` | List maintenance windows |
| `getStatusPages` | List status pages |
| `searchMonitors` | Search monitors by name or URL |

## Troubleshooting

### Connection Timeout

- Verify Uptime Kuma is running: `curl http://192.168.88.96:6754`
- Check firewall rules
- Ensure Socket.IO is enabled in Uptime Kuma

### Authentication Failed

- Verify username and password
- Check if 2FA is enabled (may need special handling)

### MCP Client Not Recognizing Tools

- Check MCP server logs
- Verify JSON-RPC protocol version matches
- Restart the MCP client

## License

MIT
