import { Request, Response } from 'express';
import { auditRepository } from '../repositories/audit.repository';
import { dashboardService } from '../services/dashboard.service';

export const dashboardController = {
  async summary(req: Request, res: Response): Promise<void> {
    const data = await dashboardService.getSummary(req.user!);
    res.status(200).json(data);
  },

  async auditLogs(req: Request, res: Response): Promise<void> {
    const limit = Number(req.query.limit || 100);
    const logs = await auditRepository.findAll(limit);
    res.status(200).json(logs);
  },
};