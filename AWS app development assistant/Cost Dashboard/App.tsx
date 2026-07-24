import { useEffect, useState } from "react";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
  ChartContainer, ChartTooltip, ChartTooltipContent,
  Badge, Spinner,
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
  cn,
} from "./shadcn";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { DollarSign, TrendingUp, AlertTriangle, Server } from "lucide-react";

interface CostData {
  currentMonthTotal: number;
  forecast: number | null;
  dailyCosts: { date: string; total: number }[];
  services: { name: string; cost: number }[];
  currency: string;
  period: { start: string; end: string };
  budget: number;
}

export default function App() {
  const [data, setData] = useState<CostData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const branchId = (window as any).__BRANCH_ID__ || "";
    const branchParam = branchId ? `?branch=${branchId}` : "";
    fetch(`/nimbus-cost-api${branchParam}`)
      .then(r => {
        if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
        return r.json();
      })
      .then(setData)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" /> Error
            </CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (!data) return null;

  const budgetPercent = Math.min((data.currentMonthTotal / data.budget) * 100, 100);
  const overBudget = data.currentMonthTotal > data.budget * 0.8;

  const chartConfig = {
    total: { label: "Daily Cost", color: "var(--chart-1)" },
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">AWS Cost Dashboard</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {data.period.start} → {data.period.end}
          </p>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Current Spend</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">${data.currentMonthTotal.toFixed(2)}</div>
              <div className="mt-2">
                <div className="flex justify-between text-xs text-muted-foreground mb-1">
                  <span>{budgetPercent.toFixed(0)}% of ${data.budget} budget</span>
                  {overBudget && <Badge variant="destructive" className="text-xs">Alert</Badge>}
                </div>
                <div className="w-full bg-muted rounded-full h-2">
                  <div
                    className={cn(
                      "h-2 rounded-full transition-all",
                      overBudget ? "bg-destructive" : "bg-primary"
                    )}
                    style={{ width: `${budgetPercent}%` }}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Forecast</CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {data.forecast !== null ? `$${data.forecast.toFixed(2)}` : "N/A"}
              </div>
              <p className="text-xs text-muted-foreground mt-1">End of month estimate</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Services</CardTitle>
              <Server className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{data.services.length}</div>
              <p className="text-xs text-muted-foreground mt-1">Active services with charges</p>
            </CardContent>
          </Card>
        </div>

        {/* Daily Cost Chart */}
        <Card>
          <CardHeader>
            <CardTitle>Daily Costs</CardTitle>
            <CardDescription>Cost per day this billing period</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="min-h-[250px] w-full">
              <BarChart data={data.dailyCosts} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => new Date(v).getDate().toString()}
                />
                <YAxis tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="total" fill="var(--color-total)" radius={4} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        {/* Service Breakdown */}
        <Card>
          <CardHeader>
            <CardTitle>Service Breakdown</CardTitle>
            <CardDescription>Cost by AWS service this month</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Service</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                  <TableHead className="text-right">% of Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.services.map((svc) => (
                  <TableRow key={svc.name}>
                    <TableCell className="font-medium">{svc.name}</TableCell>
                    <TableCell className="text-right">${svc.cost.toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                      {data.currentMonthTotal > 0
                        ? ((svc.cost / data.currentMonthTotal) * 100).toFixed(1)
                        : "0"}%
                    </TableCell>
                  </TableRow>
                ))}
                {data.services.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground">
                      No charges yet this month
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
