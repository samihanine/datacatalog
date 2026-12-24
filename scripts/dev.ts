/** `bun run dev`: the server (restarted when its files change) and Vite in front of it, on http://localhost:5173. */
const run = (...command: string[]) =>
  Bun.spawn(["bun", "scripts/with-ca.ts", ...command], { stdio: ["inherit", "inherit", "inherit"] });
const children = [run("bun", "--watch", "server/index.ts"), run("bun", "--bun", "vite")];
const stopAll = () => {
  for (const child of children) child.kill();
};
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, stopAll);
await Promise.race(children.map((child) => child.exited));
stopAll();

export {};
