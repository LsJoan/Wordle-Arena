import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import path from 'path';
import Database from 'better-sqlite3';
import { setupSocket } from './src/server/socket.js';

// Setup SQLite DB
const db = new Database(':memory:'); // Using memory for fast ephemeral storage as requested, but can be file
db.pragma('journal_mode = WAL');
db.exec(`
  CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    word TEXT NOT NULL,
    winner TEXT,
    duration INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Pass db to setupSocket if needed, but for now we can just call setupSocket(io)
setupSocket(io);

// Setup Vite in Dev mode
async function setupVite() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    // Prod: Serve static files built by Vite
    app.use(express.static(path.join(process.cwd(), 'dist')));
    // Handle SPA fallback
    app.get('*', (req, res) => {
      res.sendFile(path.join(process.cwd(), 'dist', 'index.html'));
    });
  }
}

const PORT = 3000;
setupVite().then(() => {
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on port ${PORT}`);
  });
});
