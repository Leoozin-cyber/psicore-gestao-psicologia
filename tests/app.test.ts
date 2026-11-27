import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { after, before, describe, test } from 'node:test';
import { createApp } from '../src/app';
import { pool } from '../src/config/database';
import { ensureDemoHashesInitialized } from '../src/database/seed';

let server: http.Server;
let baseUrl = '';
let createdPatientId: number | null = null;
let createdAppointmentId: number | null = null;

async function request(path: string, options: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function login(email: string, senha: string) {
  return request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, senha }),
  });
}

describe('PsiCore API — Testes de Integração e Segurança', () => {
  before(async () => {
    await ensureDemoHashesInitialized(false);
    const app = createApp();
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    if (createdAppointmentId) {
      await pool.query('DELETE FROM agendamentos WHERE id = ?', [createdAppointmentId]);
    }
    if (createdPatientId) {
      await pool.query('DELETE FROM vinculos WHERE cliente_paciente_id = ?', [createdPatientId]);
      await pool.query('DELETE FROM clientes_pacientes WHERE id = ?', [createdPatientId]);
    }

    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
  });

  test('1. GET /api/health responde com status ok', async () => {
    const res = await request('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.status, 'ok');
  });

  test('2. Rota protegida sem token retorna 401', async () => {
    const res = await request('/api/dashboard');
    assert.equal(res.status, 401);
  });

  test('3. Login com senha inválida retorna 401', async () => {
    const res = await login('admin@psicore.demo', 'SenhaErrada123');
    assert.equal(res.status, 401);
  });

  test('4. Usuários BLOQUEADO e INATIVO não conseguem logar (403)', async () => {
    const blocked = await login('marcos.bloqueado@psicore.demo', 'Psico@123');
    assert.equal(blocked.status, 403);

    const inactive = await login('bruno.inativo@psicore.demo', 'Atend@123');
    assert.equal(inactive.status, 403);
  });

  test('5. ADMIN autentica e acessa usuários e auditoria (200)', async () => {
    const auth = await login('admin@psicore.demo', 'Admin@123');
    assert.equal(auth.status, 200);
    assert.ok(auth.data.token);

    const usersRes = await request('/api/users', {}, auth.data.token);
    assert.equal(usersRes.status, 200);
    assert.ok(Array.isArray(usersRes.data) && usersRes.data.length >= 1);

    const auditRes = await request('/api/audit-logs', {}, auth.data.token);
    assert.equal(auditRes.status, 200);
    assert.ok(Array.isArray(auditRes.data));
  });

  test('6. PSICOLOGO é bloqueado em rotas de ADMIN e não pode elevar próprio perfil (403)', async () => {
    const auth = await login('clara.mendes@psicore.demo', 'Psico@123');
    assert.equal(auth.status, 200);

    const usersRes = await request('/api/users', {}, auth.data.token);
    assert.equal(usersRes.status, 403);

    const auditRes = await request('/api/audit-logs', {}, auth.data.token);
    assert.equal(auditRes.status, 403);

    const escalateRes = await request(
      '/api/auth/me',
      {
        method: 'PATCH',
        body: JSON.stringify({ perfil: 'ADMIN' }),
      },
      auth.data.token
    );
    assert.equal(escalateRes.status, 403);
  });

  test('7. Isolamento entre psicólogos e fluxo da Agenda Multiárea', async () => {
    const claraAuth = await login('clara.mendes@psicore.demo', 'Psico@123');
    const rafaelAuth = await login('rafael.costa@psicore.demo', 'Psico@123');

    // Dra. Clara cadastra paciente (vinculado automaticamente a ela)
    const createPatient = await request(
      '/api/patients',
      {
        method: 'POST',
        body: JSON.stringify({
          nome: 'Paciente Teste Automatizado',
          telefone: '(71) 98888-0000',
          data_nascimento: '1995-05-10',
          area_demanda: 'Psicologia Clínica',
        }),
      },
      claraAuth.data.token
    );
    assert.equal(createPatient.status, 201);
    createdPatientId = createPatient.data.id;

    // Dr. Rafael tenta visualizar o paciente da Dra. Clara -> 403
    const forbiddenPatient = await request(
      `/api/patients/${createdPatientId}`,
      {},
      rafaelAuth.data.token
    );
    assert.equal(forbiddenPatient.status, 403);

    // Dra. Clara cria agendamento para o paciente
    const createAppt = await request(
      '/api/appointments',
      {
        method: 'POST',
        body: JSON.stringify({
          cliente_paciente_id: createdPatientId,
          data_hora: '2026-12-15T14:00',
          area_atendimento: 'Psicologia Clínica',
          modalidade: 'ONLINE',
        }),
      },
      claraAuth.data.token
    );
    assert.equal(createAppt.status, 201);
    assert.equal(createAppt.data.status_confirmacao, 'PENDENTE');
    createdAppointmentId = createAppt.data.id;

    // Dr. Rafael tenta alterar o status do agendamento da Dra. Clara -> 403
    const forbiddenAppt = await request(
      `/api/appointments/${createdAppointmentId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status_confirmacao: 'CANCELADO' }),
      },
      rafaelAuth.data.token
    );
    assert.equal(forbiddenAppt.status, 403);

    // Dra. Clara confirma o agendamento -> 200
    const confirmAppt = await request(
      `/api/appointments/${createdAppointmentId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status_confirmacao: 'CONFIRMADO' }),
      },
      claraAuth.data.token
    );
    assert.equal(confirmAppt.status, 200);
    assert.equal(confirmAppt.data.status_confirmacao, 'CONFIRMADO');
  });

  test('8. Logout revoga o token JWT e impede reutilização (401)', async () => {
    const auth = await login('juliana.alves@psicore.demo', 'Atend@123');
    assert.equal(auth.status, 200);

    const logoutRes = await request('/api/auth/logout', { method: 'POST' }, auth.data.token);
    assert.equal(logoutRes.status, 200);

    const reuseRes = await request('/api/auth/me', {}, auth.data.token);
    assert.equal(reuseRes.status, 401);
  });
});