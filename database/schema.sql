CREATE DATABASE IF NOT EXISTS psicore_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE psicore_db;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS tokens_revogados;
DROP TABLE IF EXISTS agendamentos;
DROP TABLE IF EXISTS logs_acoes;
DROP TABLE IF EXISTS vinculos;
DROP TABLE IF EXISTS clientes_pacientes;
DROP TABLE IF EXISTS psicologos;
DROP TABLE IF EXISTS usuarios;
DROP TABLE IF EXISTS perfis;
SET FOREIGN_KEY_CHECKS = 1;

-- 1. Perfis de acesso
CREATE TABLE perfis (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome ENUM('ADMIN', 'PSICOLOGO', 'ATENDENTE') NOT NULL UNIQUE,
  descricao VARCHAR(180) NOT NULL
) ENGINE=InnoDB;

-- 2. Usuários do sistema
CREATE TABLE usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  perfil_id INT NOT NULL,
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  senha_hash VARCHAR(255) NOT NULL,
  situacao ENUM('ATIVO', 'INATIVO', 'BLOQUEADO') NOT NULL DEFAULT 'ATIVO',
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_usuarios_perfil FOREIGN KEY (perfil_id) REFERENCES perfis(id)
) ENGINE=InnoDB;

-- 3. Psicólogos (dados profissionais e área de atuação)
CREATE TABLE psicologos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL UNIQUE,
  crp VARCHAR(25) NOT NULL UNIQUE,
  area_atuacao VARCHAR(100) NOT NULL,
  telefone VARCHAR(25) NOT NULL,
  bio VARCHAR(500) NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_psicologos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

-- 4. Clientes / Pacientes (dados administrativos fictícios)
CREATE TABLE clientes_pacientes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(150) NULL,
  telefone VARCHAR(25) NOT NULL,
  data_nascimento DATE NOT NULL,
  documento VARCHAR(20) NULL,
  area_demanda VARCHAR(100) NOT NULL DEFAULT 'Psicologia Clínica',
  observacoes_admin VARCHAR(500) NULL,
  situacao ENUM('ATIVO', 'INATIVO') NOT NULL DEFAULT 'ATIVO',
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_pacientes_nome (nome),
  INDEX idx_pacientes_situacao (situacao)
) ENGINE=InnoDB;

-- 5. Vínculos entre Psicólogo e Cliente/Paciente
CREATE TABLE vinculos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  psicologo_id INT NOT NULL,
  cliente_paciente_id INT NOT NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_vinculos_psicologo FOREIGN KEY (psicologo_id) REFERENCES psicologos(id),
  CONSTRAINT fk_vinculos_paciente FOREIGN KEY (cliente_paciente_id) REFERENCES clientes_pacientes(id),
  UNIQUE KEY uq_vinculo_psico_paciente (psicologo_id, cliente_paciente_id)
) ENGINE=InnoDB;

-- 6. Logs de auditoria (imutáveis pela aplicação)
CREATE TABLE logs_acoes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NULL,
  acao VARCHAR(80) NOT NULL,
  entidade VARCHAR(60) NOT NULL,
  entidade_id INT NULL,
  detalhes VARCHAR(500) NULL,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_logs_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id),
  INDEX idx_logs_criado_em (criado_em)
) ENGINE=InnoDB;

-- 7. Entidade de inovação: Agenda Multiárea com Confirmação de Atendimento
CREATE TABLE agendamentos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  psicologo_id INT NOT NULL,
  cliente_paciente_id INT NOT NULL,
  data_hora DATETIME NOT NULL,
  area_atendimento VARCHAR(100) NOT NULL,
  modalidade ENUM('PRESENCIAL', 'ONLINE') NOT NULL DEFAULT 'PRESENCIAL',
  status_confirmacao ENUM('PENDENTE', 'CONFIRMADO', 'REALIZADO', 'CANCELADO') NOT NULL DEFAULT 'PENDENTE',
  observacao VARCHAR(350) NULL,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_agend_psicologo FOREIGN KEY (psicologo_id) REFERENCES psicologos(id),
  CONSTRAINT fk_agend_paciente FOREIGN KEY (cliente_paciente_id) REFERENCES clientes_pacientes(id),
  INDEX idx_agend_data (data_hora),
  INDEX idx_agend_status (status_confirmacao)
) ENGINE=InnoDB;

-- 8. Controle de tokens revogados no logout
CREATE TABLE tokens_revogados (
  id INT AUTO_INCREMENT PRIMARY KEY,
  token_jti VARCHAR(120) NOT NULL UNIQUE,
  expira_em DATETIME NOT NULL,
  revogado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ==========================================================
-- DADOS FICTÍCIOS PARA DEMONSTRAÇÃO (SEED)
-- ==========================================================

INSERT INTO perfis (id, nome, descricao) VALUES
  (1, 'ADMIN', 'Administrador geral: gerencia usuários, perfis, bloqueios, cadastros e auditoria'),
  (2, 'PSICOLOGO', 'Profissional de Psicologia: acessa seu painel, clientes vinculados e agenda'),
  (3, 'ATENDENTE', 'Usuário administrativo: realiza cadastros operacionais e agendamentos autorizados');

INSERT INTO usuarios (id, perfil_id, nome, email, senha_hash, situacao) VALUES
  (1, 1, 'Helena Vasconcelos', 'admin@psicore.demo', '$2a$10$SEED_PENDING_ADMIN_0000000000000000000000000000000000', 'ATIVO'),
  (2, 2, 'Dra. Clara Mendes', 'clara.mendes@psicore.demo', '$2a$10$SEED_PENDING_PSICO_0000000000000000000000000000000000', 'ATIVO'),
  (3, 2, 'Dr. Rafael Costa', 'rafael.costa@psicore.demo', '$2a$10$SEED_PENDING_PSICO_0000000000000000000000000000000000', 'ATIVO'),
  (4, 3, 'Juliana Alves', 'juliana.alves@psicore.demo', '$2a$10$SEED_PENDING_ATEND_0000000000000000000000000000000000', 'ATIVO'),
  (5, 2, 'Dr. Marcos Nogueira', 'marcos.bloqueado@psicore.demo', '$2a$10$SEED_PENDING_PSICO_0000000000000000000000000000000000', 'BLOQUEADO'),
  (6, 3, 'Bruno Santana', 'bruno.inativo@psicore.demo', '$2a$10$SEED_PENDING_ATEND_0000000000000000000000000000000000', 'INATIVO');

INSERT INTO psicologos (id, usuario_id, crp, area_atuacao, telefone, bio, ativo) VALUES
  (1, 2, '03/00101', 'Psicologia Clínica', '(71) 99900-0101', 'Atendimento a jovens e adultos com foco em organização emocional e manejo de estresse.', 1),
  (2, 3, '03/00202', 'Psicologia Organizacional e do Trabalho', '(71) 99900-0202', 'Consultoria em clima organizacional, carreira e orientação profissional.', 1),
  (3, 5, '03/00303', 'Neuropsicologia', '(71) 99900-0303', 'Avaliação cognitiva e reabilitação neuropsicológica.', 0);

INSERT INTO clientes_pacientes (id, nome, email, telefone, data_nascimento, documento, area_demanda, observacoes_admin, situacao) VALUES
  (1, 'Lucas Ferreira (Fictício)', 'lucas.f@exemplo.demo', '(71) 98801-1111', '1996-04-12', '000.000.000-01', 'Psicologia Clínica', 'Prefere atendimento no período vespertino.', 'ATIVO'),
  (2, 'Mariana Oliveira (Fictícia)', 'mariana.o@exemplo.demo', '(71) 98802-2222', '1989-09-25', '000.000.000-02', 'Psicologia Clínica', 'Atendimento online mediante confirmação prévia.', 'ATIVO'),
  (3, 'Empresa Alfa — Equipe Comercial (Fictício)', 'rh@alfa.demo', '(71) 98803-3333', '1985-01-15', '000.000.000-03', 'Psicologia Organizacional e do Trabalho', 'Acompanhamento de liderança e prevenção de burnout.', 'ATIVO'),
  (4, 'Pedro Henrique Lima (Fictício)', 'pedro.l@exemplo.demo', '(71) 98804-4444', '2001-11-03', '000.000.000-04', 'Psicologia Escolar e Educacional', 'Cadastro inativado após conclusão do ciclo de orientação.', 'INATIVO');

INSERT INTO vinculos (psicologo_id, cliente_paciente_id, ativo) VALUES
  (1, 1, 1),
  (1, 2, 1),
  (2, 3, 1),
  (1, 4, 1);

INSERT INTO agendamentos (psicologo_id, cliente_paciente_id, data_hora, area_atendimento, modalidade, status_confirmacao, observacao) VALUES
  (1, 1, DATE_ADD(NOW(), INTERVAL 1 DAY), 'Psicologia Clínica', 'PRESENCIAL', 'PENDENTE', 'Sessão semanal regular — aguardando confirmação.'),
  (1, 2, DATE_ADD(NOW(), INTERVAL 2 DAY), 'Psicologia Clínica', 'ONLINE', 'CONFIRMADO', 'Link enviado via canal institucional.'),
  (2, 3, DATE_ADD(NOW(), INTERVAL 3 DAY), 'Psicologia Organizacional e do Trabalho', 'PRESENCIAL', 'PENDENTE', 'Entrevista de mapeamento de clima da equipe.'),
  (1, 1, DATE_SUB(NOW(), INTERVAL 5 DAY), 'Psicologia Clínica', 'PRESENCIAL', 'REALIZADO', 'Atendimento concluído conforme planejamento.');

INSERT INTO logs_acoes (usuario_id, acao, entidade, entidade_id, detalhes) VALUES
  (1, 'SEED_INICIAL', 'sistema', NULL, 'Carga inicial fictícia criada para demonstração da plataforma PsiCore.'),
  (1, 'BLOQUEAR_USUARIO', 'usuarios', 5, 'Acesso do usuário Marcos Nogueira bloqueado preventivamente para revisão administrativa.');