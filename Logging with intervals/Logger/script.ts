const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const totalLogs = 50;

for (let i = 1; i <= totalLogs; i++) {
  console.error(`[LOG ${i}/${totalLogs}] Processing item ${i} — timestamp: ${new Date().toISOString()}`);
  if (i % 5 === 0 && i < totalLogs) {
    await sleep(1000);
  }
}

console.log("ok");
