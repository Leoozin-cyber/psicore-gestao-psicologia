import { Request, Response } from 'express';
import { psychologistService } from '../services/psychologist.service';

export const psychologistController = {
  async list(req: Request, res: Response): Promise<void> {
    const items = await psychologistService.list(req.user!);
    res.status(200).json(items);
  },

  async create(req: Request, res: Response): Promise<void> {
    const item = await psychologistService.create(req.user!, req.body || {});
    res.status(201).json(item);
  },

  async update(req: Request, res: Response): Promise<void> {
    const updated = await psychologistService.update(req.user!, Number(req.params.id), req.body || {});
    res.status(200).json(updated);
  },
};