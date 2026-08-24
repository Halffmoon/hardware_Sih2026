"use client";

export const dynamic = "force-dynamic";

import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { createClient } from "@/utils/supabase/client";

type BinReading = {
  id: number;
  created_at: string;
  bin_id: string;
  weight_kg: number;
  weight_grams: number;
  distance_cm: number;
  waste_height_cm: number;
  fill_percentage: number;
  status: string;
};

const supabase = createClient();

const SERIES = {
  blue: "#2a78d6",
  aqua: "#1baf7a",
};

const STATUS_COLOR: Record<string, string> = {
  EMPTY: "#0ca30c",
  NORMAL: "#2a78d6",
  "ALMOST FULL": "#fab219",
  FULL: "#d03b3b",
};

const INK = "#0b0b0b";
const INK_MUTED = "#52514e";
const GRID = "#e1e0d9";

function toCSV(rows: BinReading[]): string {
  const header = [
    "id",
    "created_at",
    "bin_id",
    "weight_kg",
    "weight_grams",
    "distance_cm",
    "waste_height_cm",
    "fill_percentage",
    "status",
  ];
  const lines = rows.map((r) =>
    header.map((key) => String(r[key as keyof BinReading] ?? "")).join(",")
  );
  return [header.join(","), ...lines].join("\n");
}

function downloadCSV(rows: BinReading[]) {
  const csv = toCSV(rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bin-report-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function StatTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-md border border-black/10 bg-white px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-black">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-zinc-500">{sub}</p>}
    </div>
  );
}

export default function Home() {
  const [readings, setReadings] = useState<BinReading[]>([]);

  useEffect(() => {
    const fetchReadings = () => {
      supabase
        .from("sih2026")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200)
        .then(({ data }) => {
          if (data) setReadings(data as BinReading[]);
        });
    };

    fetchReadings();
    const interval = setInterval(fetchReadings, 3000);

    const channel = supabase
      .channel("sih2026_changes")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "sih2026" },
        (payload) => {
          setReadings((prev) => [payload.new as BinReading, ...prev].slice(0, 200));
        }
      )
      .subscribe();

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, []);

  const latest = readings[0];

  const chartData = useMemo(
    () =>
      [...readings]
        .reverse()
        .map((r) => ({
          time: new Date(r.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          fill: r.fill_percentage,
          weight: r.weight_kg,
        })),
    [readings]
  );

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of readings) counts[r.status] = (counts[r.status] ?? 0) + 1;
    return Object.entries(counts).map(([status, count]) => ({ status, count }));
  }, [readings]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-zinc-50" style={{ colorScheme: "light" }}>
      <header className="flex items-center justify-between border-b border-black/10 bg-white px-6 py-3">
        <div>
          <h1 className="text-lg font-semibold text-black">Smart Waste Monitoring — Bin {latest?.bin_id ?? "—"}</h1>
          <p className="text-xs text-zinc-500">IoT Sensor Report · Municipal Solid Waste Division</p>
        </div>
        <button
          onClick={() => downloadCSV(readings)}
          disabled={readings.length === 0}
          className="rounded-md border border-black/15 bg-white px-3 py-1.5 text-sm font-medium text-black hover:bg-zinc-50 disabled:opacity-40"
        >
          Download Report (CSV)
        </button>
      </header>

      <main className="flex flex-1 flex-col gap-3 overflow-hidden p-4">
        {latest && (
          <div className="grid grid-cols-4 gap-3">
            <StatTile label="Fill level" value={`${latest.fill_percentage.toFixed(1)}%`} sub={latest.status} />
            <StatTile label="Weight" value={`${latest.weight_kg.toFixed(2)} kg`} />
            <StatTile label="Distance to waste" value={`${latest.distance_cm.toFixed(1)} cm`} />
            <StatTile
              label="Last updated"
              value={new Date(latest.created_at).toLocaleTimeString()}
              sub={new Date(latest.created_at).toLocaleDateString()}
            />
          </div>
        )}

        <div className="grid flex-1 grid-cols-3 gap-3 overflow-hidden">
          <div className="col-span-2 flex flex-col rounded-md border border-black/10 bg-white p-3">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-600">
              Fill level over time
            </p>
            <div className="flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                  <XAxis dataKey="time" tick={{ fontSize: 10, fill: INK_MUTED }} />
                  <YAxis
                    tick={{ fontSize: 10, fill: INK_MUTED }}
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    width={32}
                  />
                  <Tooltip formatter={(v) => [`${Number(v).toFixed(1)}%`, "Fill"]} />
                  <Area
                    type="monotone"
                    dataKey="fill"
                    stroke={SERIES.blue}
                    strokeWidth={2}
                    fill={SERIES.blue}
                    fillOpacity={0.1}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="flex flex-col rounded-md border border-black/10 bg-white p-3">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-600">
              Status distribution
            </p>
            <div className="flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusCounts}
                    dataKey="count"
                    nameKey="status"
                    innerRadius="55%"
                    outerRadius="80%"
                    paddingAngle={2}
                  >
                    {statusCounts.map((entry) => (
                      <Cell key={entry.status} fill={STATUS_COLOR[entry.status] ?? INK_MUTED} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
              {statusCounts.map((entry) => (
                <span key={entry.status} className="flex items-center gap-1.5 text-xs text-zinc-600">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: STATUS_COLOR[entry.status] ?? INK_MUTED }}
                  />
                  {entry.status}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="grid flex-1 grid-cols-3 gap-3 overflow-hidden">
          <div className="flex flex-col rounded-md border border-black/10 bg-white p-3">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-600">
              Weight over time
            </p>
            <div className="flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                  <XAxis dataKey="time" tick={{ fontSize: 10, fill: INK_MUTED }} />
                  <YAxis tick={{ fontSize: 10, fill: INK_MUTED }} width={32} />
                  <Tooltip formatter={(v) => [`${Number(v).toFixed(3)} kg`, "Weight"]} />
                  <Line type="monotone" dataKey="weight" stroke={SERIES.aqua} strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="col-span-2 flex flex-col overflow-hidden rounded-md border border-black/10 bg-white p-3">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-600">
              Recent readings
            </p>
            <div className="flex-1 overflow-y-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-white">
                  <tr className="border-b border-black/10 text-left text-zinc-500">
                    <th className="py-1.5 pr-3 font-medium">Time</th>
                    <th className="py-1.5 pr-3 font-medium">Weight (kg)</th>
                    <th className="py-1.5 pr-3 font-medium">Distance (cm)</th>
                    <th className="py-1.5 pr-3 font-medium">Fill %</th>
                    <th className="py-1.5 pr-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {readings.map((r) => (
                    <tr key={r.id} className="border-b border-black/5" style={{ color: INK }}>
                      <td className="py-1 pr-3">{new Date(r.created_at).toLocaleTimeString()}</td>
                      <td className="py-1 pr-3">{r.weight_kg.toFixed(3)}</td>
                      <td className="py-1 pr-3">{r.distance_cm.toFixed(2)}</td>
                      <td className="py-1 pr-3">{r.fill_percentage.toFixed(1)}</td>
                      <td className="py-1 pr-3">{r.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
