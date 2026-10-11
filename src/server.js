import 'dotenv/config';
import { createServer } from 'node:http';
import { pool } from './config/database.js';
import { ContractController } from './controllers/contract-controller.js';
import { HealthController } from './controllers/health-controller.js';
import { AuthController } from './controllers/auth-controller.js';
import { AuthService } from './services/auth-service.js';
import { UserRepository } from './repositories/user-repository.js';
import { verifyToken } from './config/auth.js';
import { ContractRepository } from './repositories/contract-repository.js';
import { ContractService } from './services/contract-service.js';

const port = Number(process.env.PORT ?? 3001);
const allowedOrigins = (process.env.CORS_ORIGIN ?? '*').split(',').map((origin) => origin.trim());
const maxBodyBytes = 5 * 1024 * 1024;
const contractRepository = new ContractRepository(pool);
const contractService = new ContractService(contractRepository);
const contractController = new ContractController(contractService);
const healthController = new HealthController(contractService);
const userRepository = new UserRepository(pool);
const authService = new AuthService(userRepository);
const authController = new AuthController(authService);

function sendJson(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(value));
}

function applyCors(request, response) {
  const origin = request.headers.origin;
  const allowsAnyOrigin = allowedOrigins.includes('*');
  if (allowsAnyOrigin) response.setHeader('Access-Control-Allow-Origin', '*');
  else if (origin && allowedOrigins.includes(origin)) response.setHeader('Access-Control-Allow-Origin', origin);
  if (!allowsAnyOrigin) response.setHeader('Vary', 'Origin');
  response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBodyBytes) {
      const error = new Error('A requisição excede o limite de 5 MB.');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('O corpo da requisição precisa ser um JSON válido.');
    error.statusCode = 400;
    throw error;
  }
}

const server = createServer(async (request, response) => {
  response.sendJson = (status, body) => sendJson(response, status, body);
  applyCors(request, response);

  if (request.method === 'OPTIONS') {
    response.writeHead(204);
    response.end();
    return;
  }

  const path = new URL(request.url ?? '/', 'http://localhost').pathname;
  try {
    if (request.method === 'GET' && path === '/health') {
      await healthController.check(request, response);
      return;
    }

    const publicRoutes = {
      'POST /api/auth/register': (body) => authController.register(request, response, body),
      'POST /api/auth/login': (body) => authController.login(request, response, body),
      'POST /api/auth/google': (body) => authController.google(request, response, body),
      'POST /api/auth/forgot-password': (body) => authController.requestReset(request, response, body),
      'POST /api/auth/reset-password': (body) => authController.reset(request, response, body),
    };
    const publicAction = publicRoutes[`${request.method} ${path}`];
    if (publicAction) {
      const body = await readJson(request);
      await publicAction(body);
      return;
    }

    if (path.startsWith('/api/')) {
      const token = request.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
      request.auth = token ? verifyToken(token) : null;
      if (!request.auth) {
        sendJson(response, 401, { error: 'Faça login para continuar.' });
        return;
      }
    }

    if (request.method === 'GET' && path === '/api/auth/me') {
      await authController.me(request, response);
      return;
    }
    if (request.method === 'GET' && path === '/api/contracts') {
      await contractController.list(request, response);
      return;
    }
    if (request.method === 'PUT' && path === '/api/contracts') {
      const body = await readJson(request);
      await contractController.replace(request, response, body);
      return;
    }

    sendJson(response, 404, { error: 'Rota não encontrada.' });
  } catch (error) {
    console.error('Falha na API:', error);
    sendJson(response, error.statusCode ?? 500, {
      error: error.statusCode ? error.message : 'Erro interno da API.',
    });
  }
});

await contractRepository.initialize();
await userRepository.initialize();
server.listen(port, '0.0.0.0', () => {
  console.log(`Guardião API ouvindo na porta ${port}.`);
});

async function shutdown() {
  server.close();
  await pool.end();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
