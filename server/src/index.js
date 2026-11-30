import { config } from "./config.js";
import { connectDb, closeDb } from "./db.js";
import { createServer } from "./app.js";
import { clearAllEscalations } from "./realtime.js";

try {
  await connectDb();
  console.log(`Connected to MongoDB (${config.dbName})`);
} catch (err) {
  console.error("Failed to connect to MongoDB:", err?.message || err);
  process.exit(1);
}

const { server } = createServer();

server.listen(config.port, () => {
  console.log(`HealthOS API listening on http://localhost:${config.port}`);
  console.log(`Allowed client origins: ${config.clientOrigins.join(", ")}`);
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, async () => {
    console.log(`\n${sig} received — shutting down.`);
    clearAllEscalations();
    server.close(async () => {
      await closeDb().catch(() => {});
      process.exit(0);
    });
  });
}
