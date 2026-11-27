import { Request, Response } from 'express';
import { appointmentService } from '../services/appointment.service';

export const appointmentController = {
  async list(req: Request, res: Response): Promise<void> {
    const items = await appointmentService.list(req.user!, {
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
    });
    res.status(200).json(items);
  },

  async create(req: Request, res: Response): Promise<void> {
    const item = await appointmentService.create(req.user!, req.body || {});
    res.status(201).json(item);
  },

  async updateStatus(req: Request, res: Response): Promise<void> {
    const updated = await appointmentService.updateStatus(
      req.user!,
      Number(req.params.id),
      req.body?.status_confirmacao
    );
    res.status(200).json(updated);
  },
};