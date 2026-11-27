import { auditRepository } from '../repositories/audit.repository';
import { psychologistRepository } from '../repositories/psychologist.repository';
import { userRepository } from '../repositories/user.repository';
import { AuthUser, PerfilNome, UsuarioSituacao } from '../types';
import {
  AppError,
  hashPassword,
  isValidEmail,
  isValidPassword,
  requireNonEmptyString,
} from '../utils/security';

const VALID_PROFILES: PerfilNome[] = ['ADMIN', 'PSICOLOGO', 'ATENDENTE'];
const VALID_STATUS: UsuarioSituacao[] = ['ATIVO', 'INATIVO', 'BLOQUEADO'];

export const userService = {
  async list(filters: { situacao?: string; search?: string }) {
    return userRepository.findAll(filters);
  },

  async create(
    actor: AuthUser,
    body: {
      nome?: unknown;
      email?: unknown;
      senha?: unknown;
      perfil?: unknown;
      situacao?: unknown;
      crp?: unknown;
      area_atuacao?: unknown;
      telefone?: unknown;
      bio?: unknown;
    }
  ) {
    const nome = requireNonEmptyString(body.nome, 'nome');
    const email = requireNonEmptyString(body.email, 'e-mail').toLowerCase();
    const senha = requireNonEmptyString(body.senha, 'senha');
    const perfil = requireNonEmptyString(body.perfil, 'perfil').toUpperCase() as PerfilNome;
    const situacao = ((body.situacao ? String(body.situacao).toUpperCase() : 'ATIVO') as UsuarioSituacao);

    if (!isValidEmail(email)) {
      throw new AppError(400, 'E-mail inválido.');
    }
    if (!isValidPassword(senha)) {
      throw new AppError(400, 'A senha deve conter pelo menos 6 caracteres.');
    }
    if (!VALID_PROFILES.includes(perfil)) {
      throw new AppError(400, 'Perfil inválido. Utilize ADMIN, PSICOLOGO ou ATENDENTE.');
    }
    if (!VALID_STATUS.includes(situacao)) {
      throw new AppError(400, 'Situação inválida. Utilize ATIVO, INATIVO ou BLOQUEADO.');
    }

    const perfilId = await userRepository.findPerfilIdByNome(perfil);
    if (!perfilId) {
      throw new AppError(400, 'Perfil não localizado no banco de dados.');
    }

    if (perfil === 'PSICOLOGO') {
      requireNonEmptyString(body.crp, 'CRP');
      requireNonEmptyString(body.area_atuacao, 'área de atuação');
      requireNonEmptyString(body.telefone, 'telefone');
    }

    const senhaHash = await hashPassword(senha);
    const newUserId = await userRepository.create({
      perfilId,
      nome,
      email,
      senhaHash,
      situacao,
    });

    if (perfil === 'PSICOLOGO') {
      await psychologistRepository.create({
        usuarioId: newUserId,
        crp: String(body.crp).trim(),
        areaAtuacao: String(body.area_atuacao).trim(),
        telefone: String(body.telefone).trim(),
        bio: body.bio ? String(body.bio).trim() : null,
      });
    }

    await auditRepository.log(
      actor.id,
      'CADASTRAR_USUARIO',
      'usuarios',
      newUserId,
      `Usuário ${nome} (${perfil}) criado com situação ${situacao}.`
    );

    return userRepository.findAuthRecordById(newUserId);
  },

  async update(
    actor: AuthUser,
    targetId: number,
    body: {
      nome?: unknown;
      email?: unknown;
      senha?: unknown;
      perfil?: unknown;
      situacao?: unknown;
    }
  ) {
    if (!Number.isInteger(targetId) || targetId <= 0) {
      throw new AppError(400, 'ID de usuário inválido.');
    }

    const existing = await userRepository.findAuthRecordById(targetId);
    if (!existing) {
      throw new AppError(404, 'Usuário não encontrado.');
    }

    const updateFields: {
      nome?: string;
      email?: string;
      perfilId?: number;
      situacao?: UsuarioSituacao;
      senhaHash?: string;
    } = {};

    const auditParts: string[] = [];

    if (body.nome !== undefined) {
      updateFields.nome = requireNonEmptyString(body.nome, 'nome');
      auditParts.push(`nome="${updateFields.nome}"`);
    }

    if (body.email !== undefined) {
      const email = requireNonEmptyString(body.email, 'e-mail').toLowerCase();
      if (!isValidEmail(email)) throw new AppError(400, 'E-mail inválido.');
      updateFields.email = email;
      auditParts.push(`email="${email}"`);
    }

    if (body.perfil !== undefined) {
      const perfil = String(body.perfil).toUpperCase() as PerfilNome;
      if (!VALID_PROFILES.includes(perfil)) {
        throw new AppError(400, 'Perfil inválido.');
      }
      if (actor.id === targetId && perfil !== existing.perfil) {
        throw new AppError(403, 'Você não pode alterar o próprio perfil de acesso.');
      }
      const perfilId = await userRepository.findPerfilIdByNome(perfil);
      if (!perfilId) throw new AppError(400, 'Perfil não encontrado.');
      updateFields.perfilId = perfilId;
      auditParts.push(`perfil=${perfil}`);
    }

    if (body.situacao !== undefined) {
      const situacao = String(body.situacao).toUpperCase() as UsuarioSituacao;
      if (!VALID_STATUS.includes(situacao)) {
        throw new AppError(400, 'Situação inválida. Utilize ATIVO, INATIVO ou BLOQUEADO.');
      }
      if (actor.id === targetId && situacao !== 'ATIVO') {
        throw new AppError(400, 'O administrador não pode bloquear ou inativar a própria conta.');
      }
      updateFields.situacao = situacao;
      auditParts.push(`situacao=${situacao}`);
    }

    if (body.senha !== undefined && String(body.senha).trim() !== '') {
      if (!isValidPassword(String(body.senha))) {
        throw new AppError(400, 'A nova senha deve conter no mínimo 6 caracteres.');
      }
      updateFields.senhaHash = await hashPassword(String(body.senha));
      auditParts.push('senha_redefinida');
    }

    await userRepository.update(targetId, updateFields);

    const actionName =
      updateFields.situacao === 'BLOQUEADO'
        ? 'BLOQUEAR_USUARIO'
        : updateFields.situacao === 'ATIVO' && existing.situacao === 'BLOQUEADO'
          ? 'LIBERAR_USUARIO'
          : 'ATUALIZAR_USUARIO';

    await auditRepository.log(
      actor.id,
      actionName,
      'usuarios',
      targetId,
      `Alterações em ${existing.email}: ${auditParts.join(', ') || 'sem alterações'}.`
    );

    return userRepository.findAuthRecordById(targetId);
  },
};