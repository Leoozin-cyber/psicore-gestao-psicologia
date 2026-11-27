import { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../config/database';
import { ModalidadeAtendimento, StatusConfirmacao } from '../types';

export interface AppointmentRow extends RowDataPacket {
  id: number;
  psicologo_id: number;
  psicologo_nome: string;
  cliente_paciente_id: number;
  paciente_nome: string;
  data_hora: string;
  area_atendimento: string;
  modalidade: ModalidadeAtendimento;
  status_confirmacao: StatusConfirmacao;
  observacao: string | null;
}

export const appointmentRepository = {
  async findAll(filters: {
    psicologoId?: number;
    status?: string;
  }): Promise<AppointmentRow[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters.psicologoId) {
      conditions.push('a.psicologo_id = ?');
      params.push(filters.psicologoId);
    }
    if (
      filters.status &&
      ['PENDENTE', 'CONFIRMADO', 'REALIZADO', 'CANCELADO'].includes(filters.status)
    ) {
      conditions.push('a.status_confirmacao = ?');
      params.push(filters.status);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await pool.query<AppointmentRow[]>(
      `SELECT a.id, a.psicologo_id, u.nome AS psicologo_nome,
              a.cliente_paciente_id, cp.nome AS paciente_nome,
              DATE_FORMAT(a.data_hora, '%Y-%m-%d %H:%i') AS data_hora,
              a.area_atendimento, a.modalidade, a.status_confirmacao, a.observacao
       FROM agendamentos a
       INNER JOIN psicologos ps ON ps.id = a.psicologo_id
       INNER JOIN usuarios u ON u.id = ps.usuario_id
       INNER JOIN clientes_pacientes cp ON cp.id = a.cliente_paciente_id
       ${whereClause}
       ORDER BY a.data_hora ASC`,
      params
    );
    return rows;
  },

  async findById(id: number): Promise<AppointmentRow | null> {
    const [rows] = await pool.query<AppointmentRow[]>(
      `SELECT a.id, a.psicologo_id, u.nome AS psicologo_nome,
              a.cliente_paciente_id, cp.nome AS paciente_nome,
              DATE_FORMAT(a.data_hora, '%Y-%m-%d %H:%i') AS data_hora,
              a.area_atendimento, a.modalidade, a.status_confirmacao, a.observacao
       FROM agendamentos a
       INNER JOIN psicologos ps ON ps.id = a.psicologo_id
       INNER JOIN usuarios u ON u.id = ps.usuario_id
       INNER JOIN clientes_pacientes cp ON cp.id = a.cliente_paciente_id
       WHERE a.id = ?
       LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  },

  async create(data: {
    psicologoId: number;
    pacienteId: number;
    dataHora: string;
    areaAtendimento: string;
    modalidade: ModalidadeAtendimento;
    observacao?: string | null;
  }): Promise<number> {
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO agendamentos
         (psicologo_id, cliente_paciente_id, data_hora, area_atendimento, modalidade, status_confirmacao, observacao)
       VALUES (?, ?, ?, ?, ?, 'PENDENTE', ?)`,
      [
        data.psicologoId,
        data.pacienteId,
        data.dataHora,
        data.areaAtendimento,
        data.modalidade,
        data.observacao || null,
      ]
    );
    return result.insertId;
  },

  async updateStatus(id: number, status: StatusConfirmacao): Promise<void> {
    await pool.query(
      'UPDATE agendamentos SET status_confirmacao = ? WHERE id = ?',
      [status, id]
    );
  },
};