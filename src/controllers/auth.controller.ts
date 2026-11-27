import { Request, Response } from 'express';
import { authService } from '../services/auth.service';

export const authController = {
  async login(req: Request, res: Response): Promise<void> {
    const result = await authService.login(req.body?.email, req.body?.senha);
    res.status(200).json(result);
  },

  async logout(req: Request, res: Response): Promise<void> {
    await authService.logout(req.user!);
    res.status(200).json({ message: 'Logout realizado com sucesso.' });
  },

  async me(req: Request, res: Response): Promise<void> {
    const profile = await authService.getMyProfile(req.user!);
    res.status(200).json(profile);
  },

  async updateMe(req: Request, res: Response): Promise<void> {
    const updated = await authService.updateMyProfile(req.user!, req.body || {});
    res.status(200).json(updated);
  },
};