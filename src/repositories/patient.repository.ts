import { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../config/database';
import { PacienteSituacao } from '../types';

export interface PatientRow extends RowDataPacket {
  id: number;
  nome: string;
  email: string | null;
  telefone: string;
  data_nascimento: string;
  documento: string | null;
  area_demanda: string;
  observacoes_admin: string | null;
  situacao: PacienteSituacao;
  psicologo_id: number | null;
  psicologo_nome: string | null;
  criado_em: string;
}

export const patientRepository = {
  async findAll(filters: {
    search?: string;
    situacao?: string;
    psicologoId?: number;
  }): Promise<PatientRow[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters.psicologoId) {
      conditions.push('v.psicologo_id = ? AND v.ativo = 1');
      params.push(filters.psicologoId);
    }
    if (filters.situacao && ['ATIVO', 'INATIVO'].includes(filters.situacao)) {
      conditions.push('cp.situacao = ?');
      params.push(filters.situacao);
    }
    if (filters.search && filters.search.trim()) {
      conditions.push('(cp.nome LIKE ? OR cp.telefone LIKE ? OR cp.email LIKE ?)');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term, term);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await pool.query<PatientRow[]>(
      `SELECT cp.id, cp.nome, cp.email, cp.telefone,
              DATE_FORMAT(cp.data_nascimento, '%Y-%m-%d') AS data_nascimento,
              cp.documento, cp.area_demanda, cp.observacoes_admin, cp.situacao,
              v.psicologo_id, u.nome AS psicologo_nome, cp.criado_em
       FROM clientes_pacientes cp
       LEFT JOIN vinculos v ON v.cliente_paciente_id = cp.id AND v.ativo = 1
       LEFT JOIN psicologos ps ON ps.id = v.psicologo_id
       LEFT JOIN usuarios u ON u.id = ps.usuario_id
       ${whereClause}
       ORDER BY cp.id DESC`,
      params
    );
    return rows;
  },

  async findById(id: number): Promise<PatientRow | null> {
    const [rows] = await pool.query<PatientRow[]>(
      `SELECT cp.id, cp.nome, cp.email, cp.telefone,
              DATE_FORMAT(cp.data_nascimento, '%Y-%m-%d') AS data_nascimento,
              cp.documento, cp.area_demanda, cp.observacoes_admin, cp.situacao,
              v.psicologo_id, u.nome AS psicologo_nome, cp.criado_em
       FROM clientes_pacientes cp
       LEFT JOIN vinculos v ON v.cliente_paciente_id = cp.id AND v.ativo = 1
       LEFT JOIN psicologos ps ON ps.id = v.psicologo_id
       LEFT JOIN usuarios u ON u.id = ps.usuario_id
       WHERE cp.id = ?
       LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  },

  async isLinkedToPsychologist(patientId: number, psychologistId: number): Promise<boolean> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id FROM vinculos
       WHERE cliente_paciente_id = ? AND psicologo_id = ? AND ativo = 1
       LIMIT 1`,
      [patientId, psychologistId]
    );
    return rows.length > 0;
  },

  async create(data: {
    nome: string;
    email?: string | null;
    telefone: string;
    dataNascimento: string;
    documento?: string | null;
    areaDemanda: string;
    observacoesAdmin?: string | null;
  }): Promise<number> {
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO clientes_pacientes
         (nome, email, telefone, data_nascimento, documento, area_demanda, observacoes_admin, situacao)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ATIVO')`,
      [
        data.nome,
        data.email || null,
        data.telefone,
        data.dataNascimento,
        data.documento || null,
        data.areaDemanda,
        data.observacoesAdmin || null,
      ]
    );
    return result.insertId;
  },

  async setPrimaryLink(patientId: number, psychologistId: number): Promise<void> {
    await pool.query('UPDATE vinculos SET ativo = 0 WHERE cliente_paciente_id = ?', [patientId]);
    await pool.query(
      `INSERT INTO vinculos (psicologo_id, cliente_paciente_id, ativo)
       VALUES (?, ?, 1)
       ON DUPLICATE KEY UPDATE ativo = 1`,
      [psychologistId, patientId]
    );
  },

  async update(
    id: number,
    fields: {
      nome?: string;
      email?: string | null;
      telefone?: string;
      dataNascimento?: string;
      documento?: string | null;
      areaDemanda?: string;
      observacoesAdmin?: string | null;
      situacao?: PacienteSituacao;
    }
  ): Promise<void> {
    const updates: string[] = [];
    const params: unknown[] = [];

    if (fields.nome !== undefined) {
      updates.push('nome = ?');
      params.push(fields.nome);
    }
    if (fields.email !== undefined) {
      updates.push('email = ?');
      params.push(fields.email);
    }
    if (fields.telefone !== undefined) {
      updates.push('telefone = ?');
      params.push(fields.telefone);
    }
    if (fields.dataNascimento !== undefined) {
      updates.push('data_nascimento = ?');
      params.push(fields.dataNascimento);
    }
    if (fields.documento !== undefined) {
      updates.push('documento = ?');
      params.push(fields.documento);
    }
    if (fields.areaDemanda !== undefined) {
      updates.push('area_demanda = ?');
      params.push(fields.areaDemanda);
    }
    if (fields.observacoesAdmin !== undefined) {
      updates.push('observacoes_admin = ?');
      params.push(fields.observacoesAdmin);
    }
    if (fields.situacao !== undefined) {
      updates.push('situacao = ?');
      params.push(fields.situacao);
    }

    if (updates.length === 0) return;
    params.push(id);
    await pool.query(`UPDATE clientes_pacientes SET ${updates.join(', ')} WHERE id = ?`, params);
  },
};