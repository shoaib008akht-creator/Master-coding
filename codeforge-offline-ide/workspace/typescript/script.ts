// TypeScript — Offline via Node 22+
interface Tool { name: string; ready: boolean; }
const tools: Tool[] = [
  { name: "Compiler", ready: true },
  { name: "Preview", ready: true },
  { name: "Terminal", ready: true },
];
for (const t of tools) console.log(`${t.name}: ${t.ready ? "READY" : "OFF"}`);
