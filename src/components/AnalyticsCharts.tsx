import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import type { FleetAnalytics } from '../types/mine';

interface ChartProps {
  analytics: FleetAnalytics;
}

export function VehicleStatusChart({ analytics }: ChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) {
      chartRef.current.destroy();
    }

    chartRef.current = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: ['Available', 'Assigned', 'In Transit', 'Maintenance', 'Inactive'],
        datasets: [
          {
            data: [
              analytics.availableVehicles,
              analytics.assignedVehicles,
              analytics.inTransitVehicles,
              analytics.maintenanceVehicles,
              analytics.inactiveVehicles,
            ],
            backgroundColor: [
              '#22C55E',
              '#F59E0B',
              '#38BDF8',
              '#EA580C',
              '#64748B',
            ],
            borderColor: '#131C2E',
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '66%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: '#CBD5E1',
              boxWidth: 12,
              padding: 14,
              font: { family: "'Plus Jakarta Sans', sans-serif", size: 12 },
            },
          },
        },
      },
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [
    analytics.availableVehicles,
    analytics.assignedVehicles,
    analytics.inTransitVehicles,
    analytics.maintenanceVehicles,
    analytics.inactiveVehicles,
  ]);

  return (
    <div className="h-64 w-full relative" data-testid="chart-vehicle-status">
      <canvas ref={canvasRef} aria-label="Vehicle status distribution chart" />
    </div>
  );
}

export function DailyActivityChart({ analytics }: ChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const labels = analytics.dailyActivity.map((d) => d.label);
    const totalTrips = analytics.dailyActivity.map((d) => d.totalTrips);
    const completedTrips = analytics.dailyActivity.map((d) => d.completedTrips);

    chartRef.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Total Dispatched',
            data: totalTrips,
            backgroundColor: 'rgba(245, 158, 11, 0.85)',
            borderRadius: 4,
          },
          {
            label: 'Completed Trips',
            data: completedTrips,
            backgroundColor: 'rgba(56, 189, 248, 0.85)',
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            grid: { color: 'rgba(51, 65, 85, 0.3)' },
            ticks: { color: '#94A3B8', font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(51, 65, 85, 0.3)' },
            ticks: { color: '#94A3B8', stepSize: 1, font: { size: 11 } },
          },
        },
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: '#CBD5E1',
              boxWidth: 12,
              padding: 14,
              font: { family: "'Plus Jakarta Sans', sans-serif", size: 12 },
            },
          },
        },
      },
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [analytics.dailyActivity]);

  return (
    <div className="h-64 w-full relative" data-testid="chart-daily-activity">
      <canvas ref={canvasRef} aria-label="Daily transportation activity chart" />
    </div>
  );
}

export function FleetUtilizationChart({ analytics }: ChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const labels = analytics.dailyActivity.map((d) => d.label);
    const tons = analytics.dailyActivity.map((d) => d.tonsMoved);

    chartRef.current = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Haulage Volume (Tons)',
            data: tons,
            borderColor: '#F59E0B',
            backgroundColor: 'rgba(245, 158, 11, 0.14)',
            fill: true,
            tension: 0.3,
            pointRadius: 4,
            pointBackgroundColor: '#F59E0B',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            grid: { color: 'rgba(51, 65, 85, 0.3)' },
            ticks: { color: '#94A3B8', font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(51, 65, 85, 0.3)' },
            ticks: { color: '#94A3B8', font: { size: 11 } },
          },
        },
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: '#CBD5E1',
              boxWidth: 12,
              padding: 14,
              font: { family: "'Plus Jakarta Sans', sans-serif", size: 12 },
            },
          },
        },
      },
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [analytics.dailyActivity]);

  return (
    <div className="h-64 w-full relative" data-testid="chart-fleet-utilization">
      <canvas ref={canvasRef} aria-label="Fleet haulage utilization chart" />
    </div>
  );
}

export function TripCompletionChart({ analytics }: ChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) {
      chartRef.current.destroy();
    }

    chartRef.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: ['Completed Trips', 'Active / Scheduled', 'Pending Requests', 'Active Conflicts'],
        datasets: [
          {
            label: 'Trip Operations Count',
            data: [
              analytics.completedTrips,
              analytics.activeTrips,
              analytics.pendingRequests,
              analytics.activeConflicts,
            ],
            backgroundColor: ['#22C55E', '#38BDF8', '#F59E0B', '#EF4444'],
            borderRadius: 4,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: 'rgba(51, 65, 85, 0.3)' },
            ticks: { color: '#94A3B8', stepSize: 1, font: { size: 11 } },
          },
          y: {
            grid: { display: false },
            ticks: { color: '#CBD5E1', font: { size: 11 } },
          },
        },
        plugins: {
          legend: { display: false },
        },
      },
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [
    analytics.completedTrips,
    analytics.activeTrips,
    analytics.pendingRequests,
    analytics.activeConflicts,
  ]);

  return (
    <div className="h-64 w-full relative" data-testid="chart-trip-completion">
      <canvas ref={canvasRef} aria-label="Trip completion statistics chart" />
    </div>
  );
}
