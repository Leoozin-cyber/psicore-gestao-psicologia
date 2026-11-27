import { appointmentRepository } from '../repositories/appointment.repository';
import { auditRepository } from '../repositories/audit.repository';
import { patientRepository } from '../repositories/patient.repository';
import { psychologistRepository } from '../repositories/psychologist.repository';
import { AuthUser, ModalidadeAtendimento, StatusConfirmacao } from '../types';
import { AppError, requireNonEmptyString } from '../utils/security';

const VALID_MODALITIES: ModalidadeAtendimento[] = ['PRESENCIAL', 'ONLINE'];
const VALID_STATUS: StatusConfirmacao[] = ['PENDENTE', 'CONFIRMADO', 'REALIZADO', 'CANCELADO'];

export const appointmentService = {
  async list(actor: AuthUser, filters: { status?: string }) {
    if (actor.perfil === 'PSICOLOGO') {
      if (!actor.psicologoId) return [];
      return appointmentRepository.findAll({ ...filters, psicologoId: actor.psicologoId });
    }
    return appointmentRepository.findAll(filters);
  },

  async create(
    actor: AuthUser,
    body: {
      psicologo_id?: unknown;
      cliente_paciente_id?: unknown;
      data_hora?: unknown;
      area_atendimento?: unknown;
      modalidade?: unknown;
      observacao?: unknown;
    }
  ) {
    const pacienteId = Number(body.cliente_paciente_id);
    if (!Number.isInteger(pacienteId) || pacienteId <= 0) {
      throw new AppError(400, 'Selecione um cliente/paciente válido.');
    }

    const paciente = await patientRepository.findById(pacienteId);
    if (!paciente) throw new AppError(404, 'Cliente/paciente não encontrado.');
    if (paciente.situacao !== 'ATIVO') {
      throw new AppError(400, 'Não é possível agendar atendimento para um cliente/paciente inativo.');
    }

    let psicologoId: number;
    if (actor.perfil === 'PSICOLOGO') {
      if (!actor.psicologoId) throw new AppError(400, 'Perfil de psicólogo não encontrado.');
      const linked = await patientRepository.isLinkedToPsychologist(pacienteId, actor.psicologoId);
      if (!linked) {
        throw new AppError(403, 'Acesso negado: só é possível agendar para clientes vinculados a você.');
      }
      psicologoId = actor.psicologoId;
    } else {
      psicologoId = Number(body.psicologo_id || paciente.psicologo_id);
      if (!Number.isInteger(psicologoId) || psicologoId <= 0) {
        throw new AppError(400, 'Selecione um psicólogo responsável pelo atendimento.');
      }
      const psych = await psychologistRepository.findById(psicologoId);
      if (!psych) throw new AppError(404, 'Psicólogo não encontrado.');
    }

    const rawDateTime = requireNonEmptyString(body.data_hora, 'data e hora');
    const normalizedDateTime = rawDateTime.replace('T', ' ').slice(0, 16) + ':00';
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:00$/.test(normalizedDateTime)) {
      throw new AppError(400, 'Data e hora inválidas.');
    }

    const areaAtendimento = body.area_atendimento
      ? requireNonEmptyString(body.area_atendimento, 'área de atendimento')
      : paciente.area_demanda;

    const modalidade = (body.modalidade ? String(body.modalidade).toUpperCase() : 'PRESENCIAL') as ModalidadeAtendimento;
    if (!VALID_MODALITIES.includes(modalidade)) {
      throw new AppError(400, 'Modalidade inválida. Utilize PRESENCIAL ou ONLINE.');
    }

    const id = await appointmentRepository.create({
      psicologoId,
      pacienteId,
      dataHora: normalizedDateTime,
      areaAtendimento,
      modalidade,
      observacao: body.observacao ? String(body.observacao).trim() : null,
    });

    await auditRepository.log(
      actor.id,
      'CRIAR_AGENDAMENTO',
      'agendamentos',
      id,
      `Agendamento criado para "${paciente.nome}" em ${normalizedDateTime} (${modalidade}).`
    );

    return appointmentRepository.findById(id);
  },

  async updateStatus(actor: AuthUser, id: number, statusRaw: unknown) {
    const existing = await appointmentRepository.findById(id);
    if (!existing) throw new AppError(404, 'Agendamento não encontrado.');

    if (actor.perfil === 'PSICOLOGO' && existing.psicologo_id !== actor.psicologoId) {
      throw new AppError(403, 'Acesso negado: este agendamento pertence a outro psicólogo.');
    }

    const status = requireNonEmptyString(statusRaw, 'status').toUpperCase() as StatusConfirmacao;
    if (!VALID_STATUS.includes(status)) {
      throw new AppError(400, 'Status inválido. Utilize PENDENTE, CONFIRMADO, REALIZADO ou CANCELADO.');
    }

    await appointmentRepository.updateStatus(id, status);
    await auditRepository.log(
      actor.id,
      `AGENDAMENTO_${status}`,
      'agendamentos',
      id,
      `Status do agendamento #${id} (${existing.paciente_nome}) alterado para ${status}.`
    );

    return appointmentRepository.findById(id);
  },
};