import { Request, Response } from 'express';
import { userService } from '../services/user.service';

export const userController = {
  async list(req: Request, res: Response): Promise<void> {
    const users = await userService.list({
      situacao: typeof req.query.situacao === 'string' ? req.query.situacao : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    res.status(200).json(users);
  },

  async create(req: Request, res: Response): Promise<void> {
    const user = await userService.create(req.user!, req.body || {});
    res.status(201).json(user);
  },

  async update(req: Request, res: Response): Promise<void> {
    const updated = await userService.update(req.user!, Number(req.params.id), req.body || {});
    res.status(200).json(updated);
  },
};