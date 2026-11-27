import { auditRepository } from '../repositories/audit.repository';
import { patientRepository } from '../repositories/patient.repository';
import { psychologistRepository } from '../repositories/psychologist.repository';
import { AuthUser, PacienteSituacao } from '../types';
import { AppError, isValidDateOnly, isValidEmail, requireNonEmptyString } from '../utils/security';

export const patientService = {
  async list(actor: AuthUser, filters: { search?: string; situacao?: string }) {
    if (actor.perfil === 'PSICOLOGO') {
      if (!actor.psicologoId) {
        return [];
      }
      return patientRepository.findAll({ ...filters, psicologoId: actor.psicologoId });
    }
    return patientRepository.findAll(filters);
  },

  async getById(actor: AuthUser, patientId: number) {
    if (!Number.isInteger(patientId) || patientId <= 0) {
      throw new AppError(400, 'ID de cliente/paciente inválido.');
    }

    const patient = await patientRepository.findById(patientId);
    if (!patient) {
      throw new AppError(404, 'Cliente ou paciente não encontrado.');
    }

    if (actor.perfil === 'PSICOLOGO') {
      const linked = actor.psicologoId
        ? await patientRepository.isLinkedToPsychologist(patientId, actor.psicologoId)
        : false;
      if (!linked) {
        throw new AppError(403, 'Acesso negado: este cliente/paciente não está vinculado a você.');
      }
    }

    return patient;
  },

  async create(
    actor: AuthUser,
    body: {
      nome?: unknown;
      email?: unknown;
      telefone?: unknown;
      data_nascimento?: unknown;
      documento?: unknown;
      area_demanda?: unknown;
      observacoes_admin?: unknown;
      psicologo_id?: unknown;
    }
  ) {
    const nome = requireNonEmptyString(body.nome, 'nome');
    const telefone = requireNonEmptyString(body.telefone, 'telefone');
    const dataNascimento = requireNonEmptyString(body.data_nascimento, 'data de nascimento');
    const areaDemanda = body.area_demanda
      ? requireNonEmptyString(body.area_demanda, 'área de demanda')
      : 'Psicologia Clínica';

    if (!isValidDateOnly(dataNascimento)) {
      throw new AppError(400, 'Data de nascimento inválida. Utilize o formato AAAA-MM-DD.');
    }

    const email = body.email ? String(body.email).trim().toLowerCase() : null;
    if (email && !isValidEmail(email)) {
      throw new AppError(400, 'E-mail do cliente/paciente inválido.');
    }

    let targetPsychologistId: number | null = null;
    if (actor.perfil === 'PSICOLOGO') {
      if (!actor.psicologoId) {
        throw new AppError(400, 'Seu usuário não possui registro profissional de psicólogo vinculado.');
      }
      targetPsychologistId = actor.psicologoId;
    } else if (body.psicologo_id) {
      targetPsychologistId = Number(body.psicologo_id);
      const psych = await psychologistRepository.findById(targetPsychologistId);
      if (!psych) throw new AppError(404, 'Psicólogo selecionado para vínculo não encontrado.');
    }

    const patientId = await patientRepository.create({
      nome,
      email,
      telefone,
      dataNascimento,
      documento: body.documento ? String(body.documento).trim() : null,
      areaDemanda,
      observacoesAdmin: body.observacoes_admin ? String(body.observacoes_admin).trim() : null,
    });

    if (targetPsychologistId) {
      await patientRepository.setPrimaryLink(patientId, targetPsychologistId);
    }

    await auditRepository.log(
      actor.id,
      'CADASTRAR_PACIENTE',
      'clientes_pacientes',
      patientId,
      `Cliente/paciente "${nome}" cadastrado${targetPsychologistId ? ` e vinculado ao psicólogo #${targetPsychologistId}` : ''}.`
    );

    return patientRepository.findById(patientId);
  },

  async update(
    actor: AuthUser,
    patientId: number,
    body: {
      nome?: unknown;
      email?: unknown;
      telefone?: unknown;
      data_nascimento?: unknown;
      documento?: unknown;
      area_demanda?: unknown;
      observacoes_admin?: unknown;
      situacao?: unknown;
      psicologo_id?: unknown;
    }
  ) {
    const existing = await this.getById(actor, patientId);

    const fields: {
      nome?: string;
      email?: string | null;
      telefone?: string;
      dataNascimento?: string;
      documento?: string | null;
      areaDemanda?: string;
      observacoesAdmin?: string | null;
      situacao?: PacienteSituacao;
    } = {};

    if (body.nome !== undefined) fields.nome = requireNonEmptyString(body.nome, 'nome');
    if (body.telefone !== undefined) fields.telefone = requireNonEmptyString(body.telefone, 'telefone');
    if (body.data_nascimento !== undefined) {
      const dt = requireNonEmptyString(body.data_nascimento, 'data de nascimento');
      if (!isValidDateOnly(dt)) throw new AppError(400, 'Data de nascimento inválida (AAAA-MM-DD).');
      fields.dataNascimento = dt;
    }
    if (body.email !== undefined) {
      const email = String(body.email).trim().toLowerCase() || null;
      if (email && !isValidEmail(email)) throw new AppError(400, 'E-mail inválido.');
      fields.email = email;
    }
    if (body.documento !== undefined) fields.documento = String(body.documento).trim() || null;
    if (body.area_demanda !== undefined) fields.areaDemanda = requireNonEmptyString(body.area_demanda, 'área de demanda');
    if (body.observacoes_admin !== undefined) {
      fields.observacoesAdmin = String(body.observacoes_admin).trim() || null;
    }
    if (body.situacao !== undefined) {
      const situacao = String(body.situacao).toUpperCase() as PacienteSituacao;
      if (!['ATIVO', 'INATIVO'].includes(situacao)) {
        throw new AppError(400, 'Situação inválida. Utilize ATIVO ou INATIVO.');
      }
      fields.situacao = situacao;
    }

    await patientRepository.update(patientId, fields);

    if (body.psicologo_id !== undefined && actor.perfil !== 'PSICOLOGO') {
      const psychId = Number(body.psicologo_id);
      if (psychId > 0) {
        const psych = await psychologistRepository.findById(psychId);
        if (!psych) throw new AppError(404, 'Psicólogo informado para vínculo não encontrado.');
        await patientRepository.setPrimaryLink(patientId, psychId);
      }
    }

    await auditRepository.log(
      actor.id,
      fields.situacao === 'INATIVO' ? 'INATIVAR_PACIENTE' : 'ATUALIZAR_PACIENTE',
      'clientes_pacientes',
      patientId,
      `Registro de "${existing.nome}" atualizado${fields.situacao ? ` (situação: ${fields.situacao})` : ''}.`
    );

    return patientRepository.findById(patientId);
  },
};