import http from 'node:http';

const PORT = 3001;
const tasks = new Map();
const processedOperationIds = new Set();

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

function applyOperation(op) {
  if (!op || !op.id || processedOperationIds.has(op.id)) {
    return;
  }

  processedOperationIds.add(op.id);
  const taskId = typeof op.task === 'string' ? op.task : op.task?.id;

  if (!taskId) {
    return;
  }

  switch (op.type) {
    case 'create': {
      tasks.set(taskId, {
        ...op.task,
        id: taskId,
        updatedAt: op.task?.updatedAt ?? op.timestamp ?? Date.now(),
      });
      break;
    }
    case 'update': {
      const existing = tasks.get(taskId) ?? { id: taskId };
      tasks.set(taskId, {
        ...existing,
        ...op.task,
        id: taskId,
        updatedAt: op.task?.updatedAt ?? op.timestamp ?? Date.now(),
      });
      break;
    }
    case 'delete': {
      tasks.delete(taskId);
      break;
    }
    default:
      break;
  }
}

export function createAppServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

    if (req.method === 'OPTIONS') {
      sendJson(res, 204, null);
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/tasks') {
      sendJson(res, 200, Array.from(tasks.values()));
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/sync') {
      try {
        const body = await readJsonBody(req);
        const operations = Array.isArray(body) ? body : body?.operations;

        if (!Array.isArray(operations)) {
          sendJson(res, 400, { error: 'Expected an operations array' });
          return;
        }

        for (const op of operations) {
          applyOperation(op);
        }

        sendJson(res, 200, Array.from(tasks.values()));
      } catch {
        sendJson(res, 400, { error: 'Invalid JSON payload' });
      }
      return;
    }

    sendJson(res, 404, { error: 'Not found' });
  });
}

const isEntrypoint =
  process.argv[1] && new URL(`file:///${process.argv[1].replace(/\\/g, '/')}`).href === import.meta.url;

if (isEntrypoint) {
  const server = createAppServer();
  server.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}
