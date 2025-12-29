#!/usr/bin/env node

import minimist from "minimist";
import { getAvailableToolSets, DEFAULT_PORT } from "./constants/index.js";
import { showHelp } from "./utils/showHelp.js";
import { FmpMcpServer } from "./server/index.js";
import { ServerModeEnforcer } from "./server-mode-enforcer/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { McpServerFactory } from "./mcp-server-factory/index.js";

// Parse command line arguments
const argv = minimist(process.argv.slice(2));

// Show help if requested
if (argv.help || argv.h) {
  const availableToolSets = getAvailableToolSets();
  showHelp(availableToolSets);
  process.exit(0);
}

async function main() {
  // Initialize the ServerModeEnforcer with env vars and CLI args
  // This will also validate tool sets and exit if invalid ones are found
  ServerModeEnforcer.initialize(process.env, argv);

  const transport = argv.transport || process.env.TRANSPORT || "http";
  const fmpToken = argv["fmp-token"] || process.env.FMP_ACCESS_TOKEN;

  // Check if stdio mode is requested
  if (transport === "stdio") {
    // Stdio mode - use direct MCP server
    const factory = new McpServerFactory();
    const { mcpServer } = factory.createServer({
      serverAccessToken: fmpToken,
      config: {
        FMP_ACCESS_TOKEN: fmpToken,
      },
    });

    // Use stdio transport
    const stdioTransport = new StdioServerTransport();
    await mcpServer.connect(stdioTransport);

    const handleShutdown = () => {
      console.error("\n🔌 Shutting down stdio server...");
      mcpServer.close();
      process.exit(0);
    };

    process.on("SIGINT", handleShutdown);
    process.on("SIGTERM", handleShutdown);
  } else {
    // HTTP mode - use HTTP server
    const PORT =
      argv.port || (process.env.PORT ? parseInt(process.env.PORT) : DEFAULT_PORT);

    const mcpServer = new FmpMcpServer({
      accessToken: fmpToken,
      cacheOptions: {
        maxSize: 25,
        ttl: 1000 * 60 * 60 * 2, // 2 hours
      },
    });

    mcpServer.start(PORT);

    const handleShutdown = () => {
      console.error("\n🔌 Shutting down server...");
      mcpServer.stop();
      process.exit(0);
    };

    process.on("SIGINT", handleShutdown);
    process.on("SIGTERM", handleShutdown);
  }
}

main();