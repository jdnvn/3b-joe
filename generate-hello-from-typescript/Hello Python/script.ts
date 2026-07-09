const data = {
  message: "Hello from TypeScript!",
  timestamp: new Date().toISOString(),
  bunVersion: Bun.version,
};

console.log(JSON.stringify(data, null, 2));
