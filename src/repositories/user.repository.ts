import { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../config/database';
import { PerfilNome, UsuarioSituacao } from '../types';

export interface UserWithPasswordRow extends RowDataPacket {
  id: number;
  nome: string;
  email: string;
  senha_hash: string;
  situacao: UsuarioSituacao;
  perfil_id: number;
  perfil: PerfilNome;
  psicologo_id: number | null;
}

export interface UserSafeRow extends RowDataPacket {
  id: number;
  nome: string;
  email: string;
  situacao: UsuarioSituacao;
  perfil_id: number;
  perfil: PerfilNome;
  psicologo_id: number | null;
  criado_em: string;
  atualizado_em: string;
}

export const userRepository = {
  async findByEmailWithPassword(email: string): Promise<UserWithPasswordRow | null> {
    const [rows] = await pool.query<UserWithPasswordRow[]>(
      `SELECT u.id, u.nome, u.email, u.senha_hash, u.situacao, u.perfil_id,
              p.nome AS perfil, ps.id AS psicologo_id
       FROM usuarios u
       INNER JOIN perfis p ON p.id = u.perfil_id
       LEFT JOIN psicologos ps ON ps.usuario_id = u.id
       WHERE u.email = ?
       LIMIT 1`,
      [email.toLowerCase()]
    );
    return rows[0] || null;
  },

  async findAuthRecordById(id: number): Promise<UserSafeRow | null> {
    const [rows] = await pool.query<UserSafeRow[]>(
      `SELECT u.id, u.nome, u.email, u.situacao, u.perfil_id,
              p.nome AS perfil, ps.id AS psicologo_id, u.criado_em, u.atualizado_em
       FROM usuarios u
       INNER JOIN perfis p ON p.id = u.perfil_id
       LEFT JOIN psicologos ps ON ps.usuario_id = u.id
       WHERE u.id = ?
       LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  },

  async findAll(filters: { situacao?: string; search?: string }): Promise<UserSafeRow[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters.situacao && ['ATIVO', 'INATIVO', 'BLOQUEADO'].includes(filters.situacao)) {
      conditions.push('u.situacao = ?');
      params.push(filters.situacao);
    }

    if (filters.search && filters.search.trim()) {
      conditions.push('(u.nome LIKE ? OR u.email LIKE ?)');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await pool.query<UserSafeRow[]>(
      `SELECT u.id, u.nome, u.email, u.situacao, u.perfil_id,
              p.nome AS perfil, ps.id AS psicologo_id, u.criado_em, u.atualizado_em
       FROM usuarios u
       INNER JOIN perfis p ON p.id = u.perfil_id
       LEFT JOIN psicologos ps ON ps.usuario_id = u.id
       ${whereClause}
       ORDER BY u.id DESC`,
      params
    );
    return rows;
  },

  async findPerfilIdByNome(nome: PerfilNome): Promise<number | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM perfis WHERE nome = ? LIMIT 1',
      [nome]
    );
    return rows[0]?.id ?? null;
  },

  async create(data: {
    perfilId: number;
    nome: string;
    email: string;
    senhaHash: string;
    situacao: UsuarioSituacao;
  }): Promise<number> {
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO usuarios (perfil_id, nome, email, senha_hash, situacao)
       VALUES (?, ?, ?, ?, ?)`,
      [data.perfilId, data.nome, data.email.toLowerCase(), data.senhaHash, data.situacao]
    );
    return result.insertId;
  },

  async update(
    id: number,
    fields: {
      nome?: string;
      email?: string;
      perfilId?: number;
      situacao?: UsuarioSituacao;
      senhaHash?: string;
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
      params.push(fields.email.toLowerCase());
    }
    if (fields.perfilId !== undefined) {
      updates.push('perfil_id = ?');
      params.push(fields.perfilId);
    }
    if (fields.situacao !== undefined) {
      updates.push('situacao = ?');
      params.push(fields.situacao);
    }
    if (fields.senhaHash !== undefined) {
      updates.push('senha_hash = ?');
      params.push(fields.senhaHash);
    }

    if (updates.length === 0) return;

    params.push(id);
    await pool.query(`UPDATE usuarios SET ${updates.join(', ')} WHERE id = ?`, params);
  },

  async revokeToken(jti: string, expTimestamp?: number): Promise<void> {
    const expiresAt = expTimestamp ? new Date(expTimestamp * 1000) : new Date(Date.now() + 8 * 3600 * 1000);
    await pool.query(
      `INSERT IGNORE INTO tokens_revogados (token_jti, expira_em) VALUES (?, ?)`,
      [jti, expiresAt]
    );
  },

  async isTokenRevoked(jti: string): Promise<boolean> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM tokens_revogados WHERE token_jti = ? LIMIT 1',
      [jti]
    );
    return rows.length > 0;
  },
};