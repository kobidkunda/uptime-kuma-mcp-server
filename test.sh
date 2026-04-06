#!/bin/bash
# Test script for Uptime Kuma MCP Server

export UPTIME_KUMA_URL="http://192.168.88.96:6754"
export UPTIME_KUMA_USERNAME="biolastic"
export UPTIME_KUMA_PASSWORD="Kobid@1993"

echo "Testing Uptime Kuma MCP Server..."
echo ""

# Initialize
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}'

# Wait for server to start
sleep 1

# Call getStatus tool
echo '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"getStatus","arguments":{}}}'

# Keep connection alive
echo ''
