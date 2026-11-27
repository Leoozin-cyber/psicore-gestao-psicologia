import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AuthUser, PerfilNome } from '../types';
import { AppError } from '../utils/security';
import { userRepository } from '../repositories/user.repository';

interface JwtPayload extends AuthUser {
  iat?: number;
  exp?: number;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'Autenticação obrigatória. Faça login para continuar.');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError(401, 'Token de acesso ausente.');
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
    } catch {
      throw new AppError(401, 'Sessão expirada ou token inválido. Faça login novamente.');
    }

    const revoked = await userRepository.isTokenRevoked(decoded.jti);
    if (revoked) {
      throw new AppError(401, 'Sessão encerrada. Realize login novamente.');
    }

    const currentUser = await userRepository.findAuthRecordById(decoded.id);
    if (!currentUser) {
      throw new AppError(401, 'Usuário não encontrado.');
    }

    if (currentUser.situacao === 'BLOQUEADO') {
      throw new AppError(403, 'Seu acesso está bloqueado. Procure o administrador.');
    }

    if (currentUser.situacao === 'INATIVO') {
      throw new AppError(403, 'Sua conta está inativa. Procure o administrador.');
    }

    req.user = {
      id: currentUser.id,
      nome: currentUser.nome,
      email: currentUser.email,
      perfil: currentUser.perfil,
      situacao: currentUser.situacao,
      psicologoId: currentUser.psicologo_id,
      jti: decoded.jti,
      exp: decoded.exp,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function authorizeRoles(...allowedRoles: PerfilNome[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new AppError(401, 'Usuário não autenticado.'));
    }

    if (!allowedRoles.includes(req.user.perfil)) {
      return next(new AppError(403, 'Acesso negado: você não tem permissão para esta operação.'));
    }

    next();
  };
}