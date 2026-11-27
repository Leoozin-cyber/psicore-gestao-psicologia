import { RowDataPacket } from 'mysql2';
import { pool } from '../config/database';

export interface AuditLogRow extends RowDataPacket {
  id: number;
  usuario_id: number | null;
  usuario_nome: string | null;
  usuario_email: string | null;
  acao: string;
  entidade: string;
  entidade_id: number | null;
  detalhes: string | null;
  criado_em: string;
}

export const auditRepository = {
  async log(
    usuarioId: number | null,
    acao: string,
    entidade: string,
    entidadeId: number | null,
    detalhes: string
  ): Promise<void> {
    await pool.query(
      `INSERT INTO logs_acoes (usuario_id, acao, entidade, entidade_id, detalhes)
       VALUES (?, ?, ?, ?, ?)`,
      [usuarioId, acao, entidade, entidadeId, detalhes]
    );
  },

  async findAll(limit = 100): Promise<AuditLogRow[]> {
    const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 300);
    const [rows] = await pool.query<AuditLogRow[]>(
      `SELECT l.id, l.usuario_id, u.nome AS usuario_nome, u.email AS usuario_email,
              l.acao, l.entidade, l.entidade_id, l.detalhes, l.criado_em
       FROM logs_acoes l
       LEFT JOIN usuarios u ON u.id = l.usuario_id
       ORDER BY l.criado_em DESC, l.id DESC
       LIMIT ?`,
      [safeLimit]
    );
    return rows;
  },
};