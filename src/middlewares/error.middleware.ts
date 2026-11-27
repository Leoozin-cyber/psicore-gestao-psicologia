import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/security';

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  const mysqlErr = err as { code?: string };
  if (mysqlErr?.code === 'ER_DUP_ENTRY') {
    res.status(409).json({ error: 'Já existe um registro cadastrado com estes dados únicos (e-mail ou CRP).' });
    return;
  }

  if (mysqlErr?.code === 'ER_NO_REFERENCED_ROW_2') {
    res.status(400).json({ error: 'Referência inválida informada no cadastro.' });
    return;
  }

  console.error('[PsiCore Error]', err);
  res.status(500).json({ error: 'Ocorreu um erro interno ao processar a solicitação.' });
}