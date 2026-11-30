import "dotenv/config";
import prisma from "./config/prisma.js";
import app from "./app.js";

const port = process.env.PORT;

async function main() {
  await prisma.$connect();
  console.log("Connected to database");
  app.listen(port, () => {
    console.log("listen to port ", port);
  });
}
main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
