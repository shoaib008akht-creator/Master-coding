// JavaScript (Node.js) — Offline Runtime
console.log("Hello from Node.js", process.version, "(Offline)!");
const nums = [12, 5, 29, 8, 41, 17];
const sum = nums.reduce((a, b) => a + b, 0);
console.log("Numbers:", nums.join(", "));
console.log("Sum:", sum, "| Average:", (sum / nums.length).toFixed(2));
