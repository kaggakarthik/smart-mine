import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { verifyToken } from './server/auth';
import {
  computeFleetAnalytics,
  initDatabase,
  listConflicts,
  listNotifications,
  listRequests,
  listRoutes,
  listSchedules,
  listTripTracking,
  listVehicles,
} from './server/db';
import { createApiRouter } from './server/routes';
import { VehicleSimulationService } from './server/simulation';
import type { WsEventType } from './src/types/mine';

const PORT = Number(process.env.PORT || 3000);

async function bootstrap() {
  initDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  function broadcast<T>(event: WsEventType, payload: T): void {
    const frame = JSON.stringify({
      event,
      payload,
      timestamp: new Date().toISOString(),
    });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(frame);
      }
    }
  }

  const simulation = new VehicleSimulationService(broadcast);

  wss.on('connection', (ws) => {
    ws.send(
      JSON.stringify({
        event: 'init',
        payload: {
          vehicles: listVehicles(),
          routes: listRoutes(),
          requests: listRequests(),
          schedules: listSchedules(),
          tracking: listTripTracking(),
          conflicts: listConflicts(),
          notifications: listNotifications(),
          analytics: computeFleetAnalytics(),
          simulation: simulation.getState(),
        },
        timestamp: new Date().toISOString(),
      })
    );
  });

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname !== '/ws') {
      return;
    }

    const token =
      reqUrl.searchParams.get('token') ||
      (request.headers.authorization?.startsWith('Bearer ')
        ? request.headers.authorization.slice(7).trim()
        : undefined);

    const user = verifyToken(token ?? undefined);
    if (!user) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  app.use('/api', createApiRouter(broadcast, simulation));

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true' ? { server: httpServer } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`MineFleet Ops server listening on http://0.0.0.0:${PORT}`);
    simulation.start();
  });
}

bootstrap().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
