import { auditRepository } from '../repositories/audit.repository';
import { psychologistRepository } from '../repositories/psychologist.repository';
import { userRepository } from '../repositories/user.repository';
import { AuthUser } from '../types';
import { AppError, hashPassword, isValidEmail, isValidPassword, requireNonEmptyString } from '../utils/security';

export const psychologistService = {
  async list(actor: AuthUser) {
    if (actor.perfil === 'PSICOLOGO') {
      const own = await psychologistRepository.findByUserId(actor.id);
      return own ? [own] : [];
    }
    return psychologistRepository.findAll(false);
  },

  async create(
    actor: AuthUser,
    body: {
      usuario_id?: unknown;
      nome?: unknown;
      email?: unknown;
      senha?: unknown;
      crp?: unknown;
      area_atuacao?: unknown;
      telefone?: unknown;
      bio?: unknown;
    }
  ) {
    const crp = requireNonEmptyString(body.crp, 'CRP');
    const areaAtuacao = requireNonEmptyString(body.area_atuacao, 'área de atuação');
    const telefone = requireNonEmptyString(body.telefone, 'telefone');
    const bio = body.bio ? String(body.bio).trim() : null;

    let usuarioId: number;

    if (body.usuario_id) {
      usuarioId = Number(body.usuario_id);
      const user = await userRepository.findAuthRecordById(usuarioId);
      if (!user) throw new AppError(404, 'Usuário informado não foi encontrado.');
    } else {
      const nome = requireNonEmptyString(body.nome, 'nome');
      const email = requireNonEmptyString(body.email, 'e-mail').toLowerCase();
      const senha = requireNonEmptyString(body.senha, 'senha');

      if (!isValidEmail(email)) throw new AppError(400, 'E-mail inválido.');
      if (!isValidPassword(senha)) throw new AppError(400, 'Senha deve ter no mínimo 6 caracteres.');

      const perfilId = await userRepository.findPerfilIdByNome('PSICOLOGO');
      if (!perfilId) throw new AppError(500, 'Perfil PSICOLOGO não configurado.');

      const senhaHash = await hashPassword(senha);
      usuarioId = await userRepository.create({
        perfilId,
        nome,
        email,
        senhaHash,
        situacao: 'ATIVO',
      });
    }

    const existingPsych = await psychologistRepository.findByUserId(usuarioId);
    if (existingPsych) {
      throw new AppError(409, 'Este usuário já possui cadastro profissional de psicólogo.');
    }

    const psychId = await psychologistRepository.create({
      usuarioId,
      crp,
      areaAtuacao,
      telefone,
      bio,
    });

    await auditRepository.log(
      actor.id,
      'CADASTRAR_PSICOLOGO',
      'psicologos',
      psychId,
      `Psicólogo cadastrado com CRP ${crp} (${areaAtuacao}).`
    );

    return psychologistRepository.findById(psychId);
  },

  async update(
    actor: AuthUser,
    id: number,
    body: {
      crp?: unknown;
      area_atuacao?: unknown;
      telefone?: unknown;
      bio?: unknown;
      ativo?: unknown;
    }
  ) {
    const existing = await psychologistRepository.findById(id);
    if (!existing) throw new AppError(404, 'Psicólogo não encontrado.');

    if (actor.perfil === 'PSICOLOGO' && actor.psicologoId !== id) {
      throw new AppError(403, 'Você só pode editar o seu próprio perfil profissional.');
    }

    const fields: {
      crp?: string;
      areaAtuacao?: string;
      telefone?: string;
      bio?: string | null;
      ativo?: boolean;
    } = {};

    if (body.crp !== undefined) fields.crp = requireNonEmptyString(body.crp, 'CRP');
    if (body.area_atuacao !== undefined) fields.areaAtuacao = requireNonEmptyString(body.area_atuacao, 'área de atuação');
    if (body.telefone !== undefined) fields.telefone = requireNonEmptyString(body.telefone, 'telefone');
    if (body.bio !== undefined) fields.bio = String(body.bio).trim() || null;
    if (body.ativo !== undefined && actor.perfil === 'ADMIN') {
      fields.ativo = Boolean(body.ativo);
    }

    await psychologistRepository.update(id, fields);
    await auditRepository.log(actor.id, 'ATUALIZAR_PSICOLOGO', 'psicologos', id, `Dados do psicólogo ${existing.nome} atualizados.`);
    return psychologistRepository.findById(id);
  },
};