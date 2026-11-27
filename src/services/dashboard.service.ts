import { RowDataPacket } from 'mysql2';
import { pool } from '../config/database';
import { AuthUser } from '../types';

export const dashboardService = {
  async getSummary(actor: AuthUser) {
    if (actor.perfil === 'PSICOLOGO' && actor.psicologoId) {
      const [[patients]] = await pool.query<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN cp.situacao = 'ATIVO' THEN 1 ELSE 0 END) AS ativos
         FROM vinculos v
         INNER JOIN clientes_pacientes cp ON cp.id = v.cliente_paciente_id
         WHERE v.psicologo_id = ? AND v.ativo = 1`,
        [actor.psicologoId]
      );

      const [[appointments]] = await pool.query<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN status_confirmacao = 'PENDENTE' THEN 1 ELSE 0 END) AS pendentes,
           SUM(CASE WHEN status_confirmacao = 'CONFIRMADO' THEN 1 ELSE 0 END) AS confirmados,
           SUM(CASE WHEN status_confirmacao = 'REALIZADO' THEN 1 ELSE 0 END) AS realizados
         FROM agendamentos
         WHERE psicologo_id = ?`,
        [actor.psicologoId]
      );

      return {
        scope: 'PSICOLOGO',
        meusPacientesTotal: Number(patients?.total || 0),
        meusPacientesAtivos: Number(patients?.ativos || 0),
        agendamentosPendentes: Number(appointments?.pendentes || 0),
        agendamentosConfirmados: Number(appointments?.confirmados || 0),
        atendimentosRealizados: Number(appointments?.realizados || 0),
      };
    }

    const [[users]] = await pool.query<RowDataPacket[]>(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN situacao = 'ATIVO' THEN 1 ELSE 0 END) AS ativos,
         SUM(CASE WHEN situacao = 'INATIVO' THEN 1 ELSE 0 END) AS inativos,
         SUM(CASE WHEN situacao = 'BLOQUEADO' THEN 1 ELSE 0 END) AS bloqueados
       FROM usuarios`
    );

    const [[psychs]] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS total FROM psicologos'
    );

    const [[patients]] = await pool.query<RowDataPacket[]>(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN situacao = 'ATIVO' THEN 1 ELSE 0 END) AS ativos
       FROM clientes_pacientes`
    );

    const [[appointments]] = await pool.query<RowDataPacket[]>(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status_confirmacao = 'PENDENTE' THEN 1 ELSE 0 END) AS pendentes,
         SUM(CASE WHEN status_confirmacao = 'CONFIRMADO' THEN 1 ELSE 0 END) AS confirmados,
         SUM(CASE WHEN status_confirmacao = 'REALIZADO' THEN 1 ELSE 0 END) AS realizados
       FROM agendamentos`
    );

    return {
      scope: actor.perfil,
      usuariosTotal: Number(users?.total || 0),
      usuariosAtivos: Number(users?.ativos || 0),
      usuariosInativos: Number(users?.inativos || 0),
      usuariosBloqueados: Number(users?.bloqueados || 0),
      psicologosTotal: Number(psychs?.total || 0),
      pacientesTotal: Number(patients?.total || 0),
      pacientesAtivos: Number(patients?.ativos || 0),
      agendamentosPendentes: Number(appointments?.pendentes || 0),
      agendamentosConfirmados: Number(appointments?.confirmados || 0),
      atendimentosRealizados: Number(appointments?.realizados || 0),
    };
  },
};