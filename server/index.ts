import { startServer } from "./app";

const server = startServer();
console.log(`Datacatalog: http://localhost:${server.port}`);
