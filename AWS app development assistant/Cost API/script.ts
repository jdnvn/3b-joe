import { CostExplorerClient, GetCostAndUsageCommand, GetCostForecastCommand } from "@aws-sdk/client-cost-explorer";

// Read stdin (HTTP request) - not needed but must consume
await Bun.stdin.text();

const client = new CostExplorerClient({ region: process.env.AWS_REGION || "us-east-1" });

const now = new Date();
const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

const fmt = (d: Date) => d.toISOString().slice(0, 10);

// Current month cost by service (daily granularity)
const costByService = await client.send(new GetCostAndUsageCommand({
  TimePeriod: { Start: fmt(startOfMonth), End: fmt(tomorrow) },
  Granularity: "DAILY",
  Metrics: ["UnblendedCost"],
  GroupBy: [{ Type: "DIMENSION", Key: "SERVICE" }],
}));

// Total current month
const totalCmd = await client.send(new GetCostAndUsageCommand({
  TimePeriod: { Start: fmt(startOfMonth), End: fmt(tomorrow) },
  Granularity: "MONTHLY",
  Metrics: ["UnblendedCost"],
}));

// Forecast (may fail if not enough history)
let forecast: number | null = null;
try {
  if (tomorrow < endOfMonth) {
    const forecastRes = await client.send(new GetCostForecastCommand({
      TimePeriod: { Start: fmt(tomorrow), End: fmt(endOfMonth) },
      Granularity: "MONTHLY",
      Metric: "UNBLENDED_COST",
    }));
    forecast = parseFloat(forecastRes.Total?.Amount || "0");
  }
} catch (e: any) {
  console.error("Forecast unavailable:", e.message);
}

const totalAmount = parseFloat(totalCmd.ResultsByTime?.[0]?.Total?.UnblendedCost?.Amount || "0");

// Build daily totals
const dailyCosts = (costByService.ResultsByTime || []).map(period => {
  const total = (period.Groups || []).reduce((sum, g) => {
    return sum + parseFloat(g.Metrics?.UnblendedCost?.Amount || "0");
  }, 0);
  return { date: period.TimePeriod?.Start, total: Math.round(total * 100) / 100 };
});

// Service breakdown
const serviceMap: Record<string, number> = {};
for (const period of costByService.ResultsByTime || []) {
  for (const group of period.Groups || []) {
    const service = group.Keys?.[0] || "Unknown";
    const amount = parseFloat(group.Metrics?.UnblendedCost?.Amount || "0");
    serviceMap[service] = (serviceMap[service] || 0) + amount;
  }
}
const services = Object.entries(serviceMap)
  .map(([name, cost]) => ({ name, cost: Math.round(cost * 100) / 100 }))
  .sort((a, b) => b.cost - a.cost)
  .filter(s => s.cost > 0);

const result = {
  currentMonthTotal: Math.round(totalAmount * 100) / 100,
  forecast: forecast !== null ? Math.round(forecast * 100) / 100 : null,
  dailyCosts,
  services,
  currency: "USD",
  period: { start: fmt(startOfMonth), end: fmt(tomorrow) },
  budget: 10,
};

const body = JSON.stringify(result, null, 2);
const response = `HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\n\r\n${body}`;
process.stdout.write(response);
