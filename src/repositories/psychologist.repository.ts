import { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../config/database';

export interface PsychologistRow extends RowDataPacket {
  id: number;
  usuario_id: number;
  nome: string;
  email: string;
  situacao: string;
  crp: string;
  area_atuacao: string;
  telefone: string;
  bio: string | null;
  ativo: number;
  criado_em: string;
}

export const psychologistRepository = {
  async findAll(onlyActive = false): Promise<PsychologistRow[]> {
    const where = onlyActive ? "WHERE ps.ativo = 1 AND u.situacao = 'ATIVO'" : '';
    const [rows] = await pool.query<PsychologistRow[]>(
      `SELECT ps.id, ps.usuario_id, u.nome, u.email, u.situacao,
              ps.crp, ps.area_atuacao, ps.telefone, ps.bio, ps.ativo, ps.criado_em
       FROM psicologos ps
       INNER JOIN usuarios u ON u.id = ps.usuario_id
       ${where}
       ORDER BY u.nome ASC`
    );
    return rows;
  },

  async findById(id: number): Promise<PsychologistRow | null> {
    const [rows] = await pool.query<PsychologistRow[]>(
      `SELECT ps.id, ps.usuario_id, u.nome, u.email, u.situacao,
              ps.crp, ps.area_atuacao, ps.telefone, ps.bio, ps.ativo, ps.criado_em
       FROM psicologos ps
       INNER JOIN usuarios u ON u.id = ps.usuario_id
       WHERE ps.id = ?
       LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  },

  async findByUserId(usuarioId: number): Promise<PsychologistRow | null> {
    const [rows] = await pool.query<PsychologistRow[]>(
      `SELECT ps.id, ps.usuario_id, u.nome, u.email, u.situacao,
              ps.crp, ps.area_atuacao, ps.telefone, ps.bio, ps.ativo, ps.criado_em
       FROM psicologos ps
       INNER JOIN usuarios u ON u.id = ps.usuario_id
       WHERE ps.usuario_id = ?
       LIMIT 1`,
      [usuarioId]
    );
    return rows[0] || null;
  },

  async create(data: {
    usuarioId: number;
    crp: string;
    areaAtuacao: string;
    telefone: string;
    bio?: string | null;
  }): Promise<number> {
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO psicologos (usuario_id, crp, area_atuacao, telefone, bio, ativo)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [data.usuarioId, data.crp, data.areaAtuacao, data.telefone, data.bio || null]
    );
    return result.insertId;
  },

  async update(
    id: number,
    fields: {
      crp?: string;
      areaAtuacao?: string;
      telefone?: string;
      bio?: string | null;
      ativo?: boolean;
    }
  ): Promise<void> {
    const updates: string[] = [];
    const params: unknown[] = [];

    if (fields.crp !== undefined) {
      updates.push('crp = ?');
      params.push(fields.crp);
    }
    if (fields.areaAtuacao !== undefined) {
      updates.push('area_atuacao = ?');
      params.push(fields.areaAtuacao);
    }
    if (fields.telefone !== undefined) {
      updates.push('telefone = ?');
      params.push(fields.telefone);
    }
    if (fields.bio !== undefined) {
      updates.push('bio = ?');
      params.push(fields.bio);
    }
    if (fields.ativo !== undefined) {
      updates.push('ativo = ?');
      params.push(fields.ativo ? 1 : 0);
    }

    if (updates.length === 0) return;

    params.push(id);
    await pool.query(`UPDATE psicologos SET ${updates.join(', ')} WHERE id = ?`, params);
  },
};