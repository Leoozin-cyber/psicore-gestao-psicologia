import { Request, Response } from 'express';
import { patientService } from '../services/patient.service';

export const patientController = {
  async list(req: Request, res: Response): Promise<void> {
    const items = await patientService.list(req.user!, {
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      situacao: typeof req.query.situacao === 'string' ? req.query.situacao : undefined,
    });
    res.status(200).json(items);
  },

  async getById(req: Request, res: Response): Promise<void> {
    const item = await patientService.getById(req.user!, Number(req.params.id));
    res.status(200).json(item);
  },

  async create(req: Request, res: Response): Promise<void> {
    const item = await patientService.create(req.user!, req.body || {});
    res.status(201).json(item);
  },

  async update(req: Request, res: Response): Promise<void> {
    const item = await patientService.update(req.user!, Number(req.params.id), req.body || {});
    res.status(200).json(item);
  },
};