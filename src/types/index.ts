export type PerfilNome = 'ADMIN' | 'PSICOLOGO' | 'ATENDENTE';
export type UsuarioSituacao = 'ATIVO' | 'INATIVO' | 'BLOQUEADO';
export type PacienteSituacao = 'ATIVO' | 'INATIVO';
export type ModalidadeAtendimento = 'PRESENCIAL' | 'ONLINE';
export type StatusConfirmacao = 'PENDENTE' | 'CONFIRMADO' | 'REALIZADO' | 'CANCELADO';

export interface AuthUser {
  id: number;
  nome: string;
  email: string;
  perfil: PerfilNome;
  situacao: UsuarioSituacao;
  psicologoId: number | null;
  jti: string;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}