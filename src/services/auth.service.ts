import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { auditRepository } from '../repositories/audit.repository';
import { psychologistRepository } from '../repositories/psychologist.repository';
import { userRepository } from '../repositories/user.repository';
import { AuthUser } from '../types';
import {
  AppError,
  comparePassword,
  hashPassword,
  isValidEmail,
  isValidPassword,
  requireNonEmptyString,
} from '../utils/security';

export const authService = {
  async login(emailRaw: unknown, senhaRaw: unknown) {
    const email = requireNonEmptyString(emailRaw, 'e-mail').toLowerCase();
    const senha = requireNonEmptyString(senhaRaw, 'senha');

    if (!isValidEmail(email)) {
      throw new AppError(400, 'Informe um e-mail válido.');
    }

    const user = await userRepository.findByEmailWithPassword(email);
    if (!user) {
      throw new AppError(401, 'Credenciais inválidas. Verifique e-mail e senha.');
    }

    const passwordValid = await comparePassword(senha, user.senha_hash);
    if (!passwordValid) {
      await auditRepository.log(
        user.id,
        'LOGIN_FALHA',
        'usuarios',
        user.id,
        'Tentativa de login com senha inválida.'
      );
      throw new AppError(401, 'Credenciais inválidas. Verifique e-mail e senha.');
    }

    if (user.situacao === 'BLOQUEADO') {
      throw new AppError(403, 'Acesso bloqueado. Entre em contato com o administrador.');
    }

    if (user.situacao === 'INATIVO') {
      throw new AppError(403, 'Conta inativa. Solicite a reativação ao administrador.');
    }

    const jti = crypto.randomUUID();
    const payload: AuthUser = {
      id: user.id,
      nome: user.nome,
      email: user.email,
      perfil: user.perfil,
      situacao: user.situacao,
      psicologoId: user.psicologo_id,
      jti,
    };

    const token = jwt.sign(payload, env.jwtSecret, {
      expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
    });

    await auditRepository.log(user.id, 'LOGIN_SUCESSO', 'usuarios', user.id, `Login realizado (${user.perfil}).`);

    return {
      token,
      user: {
        id: user.id,
        nome: user.nome,
        email: user.email,
        perfil: user.perfil,
        situacao: user.situacao,
        psicologoId: user.psicologo_id,
      },
    };
  },

  async logout(user: AuthUser): Promise<void> {
    await userRepository.revokeToken(user.jti, user.exp);
    await auditRepository.log(user.id, 'LOGOUT', 'usuarios', user.id, 'Sessão encerrada com revogação de token.');
  },

  async getMyProfile(user: AuthUser) {
    const account = await userRepository.findAuthRecordById(user.id);
    if (!account) {
      throw new AppError(404, 'Usuário não encontrado.');
    }
    const psychologist = user.perfil === 'PSICOLOGO'
      ? await psychologistRepository.findByUserId(user.id)
      : null;

    return {
      user: account,
      psychologist,
    };
  },

  async updateMyProfile(
    user: AuthUser,
    body: {
      nome?: unknown;
      senha?: unknown;
      telefone?: unknown;
      area_atuacao?: unknown;
      bio?: unknown;
      perfil?: unknown;
      situacao?: unknown;
    }
  ) {
    // Regra de negócio: nenhum usuário pode elevar a própria permissão ou alterar sua situação
    if (body.perfil !== undefined || body.situacao !== undefined) {
      throw new AppError(403, 'Não é permitido alterar o próprio perfil de acesso ou situação.');
    }

    const userUpdate: { nome?: string; senhaHash?: string } = {};
    if (body.nome !== undefined) {
      userUpdate.nome = requireNonEmptyString(body.nome, 'nome');
    }
    if (body.senha !== undefined && String(body.senha).trim() !== '') {
      if (!isValidPassword(String(body.senha))) {
        throw new AppError(400, 'A nova senha deve conter no mínimo 6 caracteres.');
      }
      userUpdate.senhaHash = await hashPassword(String(body.senha));
    }

    await userRepository.update(user.id, userUpdate);

    if (user.perfil === 'PSICOLOGO' && user.psicologoId) {
      const psychUpdate: { telefone?: string; areaAtuacao?: string; bio?: string | null } = {};
      if (body.telefone !== undefined) {
        psychUpdate.telefone = requireNonEmptyString(body.telefone, 'telefone');
      }
      if (body.area_atuacao !== undefined) {
        psychUpdate.areaAtuacao = requireNonEmptyString(body.area_atuacao, 'área de atuação');
      }
      if (body.bio !== undefined) {
        psychUpdate.bio = String(body.bio).trim() || null;
      }
      await psychologistRepository.update(user.psicologoId, psychUpdate);
    }

    await auditRepository.log(user.id, 'ATUALIZAR_PERFIL_PROPRIO', 'usuarios', user.id, 'Usuário atualizou os próprios dados.');
    return this.getMyProfile(user);
  },
};