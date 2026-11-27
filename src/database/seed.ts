import { RowDataPacket } from 'mysql2';
import { pool } from '../config/database';
import { hashPassword } from '../utils/security';

const DEMO_PASSWORDS: Record<string, string> = {
  'admin@psicore.demo': 'Admin@123',
  'clara.mendes@psicore.demo': 'Psico@123',
  'rafael.costa@psicore.demo': 'Psico@123',
  'juliana.alves@psicore.demo': 'Atend@123',
  'marcos.bloqueado@psicore.demo': 'Psico@123',
  'bruno.inativo@psicore.demo': 'Atend@123',
};

export async function ensureDemoHashesInitialized(force = false): Promise<void> {
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT id, email, senha_hash FROM usuarios'
  );

  for (const row of rows) {
    const email = String(row.email).toLowerCase();
    const demoPass = DEMO_PASSWORDS[email];
    const isPending = String(row.senha_hash || '').startsWith('$2a$10$SEED_PENDING_');

    if (demoPass && (force || isPending)) {
      const realHash = await hashPassword(demoPass);
      await pool.query('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [realHash, row.id]);
    }
  }
}

if (require.main === module) {
  ensureDemoHashesInitialized(true)
    .then(() => {
      console.log('Hashes bcrypt dos usuários de demonstração atualizados com sucesso.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Erro ao executar seed:', err);
      process.exit(1);
    });
}