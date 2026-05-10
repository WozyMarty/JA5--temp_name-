'use strict';
const path = require('path');
const Database = require('better-sqlite3');
require('dotenv').config();

const DB_PATH = path.resolve(__dirname, '../../', process.env.DB_PATH || './data/vigiai.db');
let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
    seedData();
  }
  return db;
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      email       TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role        TEXT NOT NULL DEFAULT 'operator' CHECK(role IN ('admin','operator','client')),
      phone       TEXT,
      client_id   TEXT REFERENCES clients(id),
      active      INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      last_login  TEXT
    );

    CREATE TABLE IF NOT EXISTS clients (
      id            TEXT PRIMARY KEY,
      name          TEXT NOT NULL,
      cnpj          TEXT UNIQUE,
      address       TEXT,
      contact_phone TEXT,
      active        INTEGER NOT NULL DEFAULT 1,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS equipment (
      id          TEXT PRIMARY KEY,
      client_id   TEXT NOT NULL REFERENCES clients(id),
      name        TEXT NOT NULL,
      type        TEXT NOT NULL CHECK(type IN ('refrigerator','cold_chamber','display','internal_machine','external_machine','other')),
      location    TEXT,
      min_temp    REAL DEFAULT -25,
      max_temp    REAL DEFAULT 8,
      unit        TEXT DEFAULT 'Celsius',
      active      INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS equipment_readings (
      id            TEXT PRIMARY KEY,
      equipment_id  TEXT NOT NULL REFERENCES equipment(id),
      temperature   REAL,
      humidity      REAL,
      status        TEXT NOT NULL DEFAULT 'normal' CHECK(status IN ('normal','warning','critical','offline')),
      raw_data      TEXT,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id            TEXT PRIMARY KEY,
      equipment_id  TEXT NOT NULL REFERENCES equipment(id),
      client_id     TEXT NOT NULL REFERENCES clients(id),
      severity      TEXT NOT NULL CHECK(severity IN ('info','warning','critical')),
      message       TEXT NOT NULL,
      sent_whatsapp INTEGER NOT NULL DEFAULT 0,
      resolved      INTEGER NOT NULL DEFAULT 0,
      resolved_at   TEXT,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_sessions (
      id          TEXT PRIMARY KEY,
      user_id     TEXT NOT NULL REFERENCES users(id),
      messages    TEXT NOT NULL DEFAULT '[]',
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS whatsapp_authorized (
      id          TEXT PRIMARY KEY,
      phone       TEXT UNIQUE NOT NULL,
      user_id     TEXT REFERENCES users(id),
      client_id   TEXT REFERENCES clients(id),
      active      INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id          TEXT PRIMARY KEY,
      user_id     TEXT NOT NULL REFERENCES users(id),
      token_hash  TEXT UNIQUE NOT NULL,
      expires_at  TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_readings_equipment ON equipment_readings(equipment_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_alerts_client ON alerts(client_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_alerts_unresolved ON alerts(resolved, created_at DESC);
  `);
}

function seedData() {
  const bcrypt = require('bcryptjs');
  const { v4: uuidv4 } = require('uuid');

  const existingAdmin = db.prepare("SELECT id FROM users WHERE email = 'admin@vigiai.com'").get();
  if (existingAdmin) return;

  console.log('🌱 Aplicando seed de dados iniciais...');

  // Clientes (supermercados)
  const clients = [
    { id: uuidv4(), name: 'Supermercado Bom Preço', cnpj: '12.345.678/0001-90', address: 'Av. Principal, 100 - Centro', contact_phone: '5511999990001' },
    { id: uuidv4(), name: 'Mercado Família Silva', cnpj: '98.765.432/0001-10', address: 'Rua das Flores, 250 - Jardim', contact_phone: '5511999990002' },
    { id: uuidv4(), name: 'Supermercado Central', cnpj: '11.222.333/0001-44', address: 'Praça Central, 1 - Downtown', contact_phone: '5511999990003' },
  ];
  const insertClient = db.prepare('INSERT INTO clients (id,name,cnpj,address,contact_phone) VALUES (@id,@name,@cnpj,@address,@contact_phone)');
  clients.forEach(c => insertClient.run(c));

  // Usuários
  const adminHash = bcrypt.hashSync('Admin@2025!', 12);
  const opHash    = bcrypt.hashSync('Operator@2025!', 12);
  const clientHash = bcrypt.hashSync('Client@2025!', 12);

  const users = [
    { id: uuidv4(), name: 'Administrador Sistema', email: 'admin@vigiai.com', password_hash: adminHash, role: 'admin', phone: null, client_id: null },
    { id: uuidv4(), name: 'Operador Técnico', email: 'operador@vigiai.com', password_hash: opHash, role: 'operator', phone: '5511988880001', client_id: null },
    { id: uuidv4(), name: 'Gerente Bom Preço', email: 'gerente@bompreco.com', password_hash: clientHash, role: 'client', phone: '5511999990001', client_id: clients[0].id },
    { id: uuidv4(), name: 'Gerente Família Silva', email: 'gerente@familiasilva.com', password_hash: clientHash, role: 'client', phone: '5511999990002', client_id: clients[1].id },
  ];
  const insertUser = db.prepare('INSERT INTO users (id,name,email,password_hash,role,phone,client_id) VALUES (@id,@name,@email,@password_hash,@role,@phone,@client_id)');
  users.forEach(u => insertUser.run(u));

  // Equipamentos por cliente
  const equipmentData = [
    // Cliente 0 — Bom Preço
    { id: uuidv4(), client_id: clients[0].id, name: 'Câmara Fria Carnes', type: 'cold_chamber', location: 'Depósito B1', min_temp: -22, max_temp: -15 },
    { id: uuidv4(), client_id: clients[0].id, name: 'Expositor Laticínios', type: 'display', location: 'Corredor 3', min_temp: 2, max_temp: 8 },
    { id: uuidv4(), client_id: clients[0].id, name: 'Refrigerador Bebidas', type: 'refrigerator', location: 'Corredor 5', min_temp: 1, max_temp: 10 },
    { id: uuidv4(), client_id: clients[0].id, name: 'Freezer Sorvetes', type: 'display', location: 'Corredor 4', min_temp: -25, max_temp: -18 },
    // Cliente 1 — Família Silva
    { id: uuidv4(), client_id: clients[1].id, name: 'Câmara Fria Congelados', type: 'cold_chamber', location: 'Depósito', min_temp: -20, max_temp: -12 },
    { id: uuidv4(), client_id: clients[1].id, name: 'Expositor Frios', type: 'display', location: 'Setor Frios', min_temp: 0, max_temp: 6 },
    { id: uuidv4(), client_id: clients[1].id, name: 'Refrigerador Frutas', type: 'refrigerator', location: 'Hortifruti', min_temp: 4, max_temp: 12 },
    // Cliente 2 — Central
    { id: uuidv4(), client_id: clients[2].id, name: 'Câmara Fria Geral', type: 'cold_chamber', location: 'Armazém', min_temp: -18, max_temp: -10 },
    { id: uuidv4(), client_id: clients[2].id, name: 'Expositor Padaria', type: 'display', location: 'Padaria', min_temp: 2, max_temp: 8 },
    { id: uuidv4(), client_id: clients[2].id, name: 'Máquina Gelo', type: 'internal_machine', location: 'Cozinha', min_temp: -5, max_temp: 0 },
  ];
  const insertEquip = db.prepare('INSERT INTO equipment (id,client_id,name,type,location,min_temp,max_temp) VALUES (@id,@client_id,@name,@type,@location,@min_temp,@max_temp)');
  equipmentData.forEach(e => insertEquip.run(e));

  // WhatsApp autorizado (números de exemplo)
  const insertWA = db.prepare('INSERT INTO whatsapp_authorized (id,phone,user_id,client_id) VALUES (@id,@phone,@user_id,@client_id)');
  insertWA.run({ id: uuidv4(), phone: '5511999990001', user_id: users[2].id, client_id: clients[0].id });
  insertWA.run({ id: uuidv4(), phone: '5511999990002', user_id: users[3].id, client_id: clients[1].id });
  insertWA.run({ id: uuidv4(), phone: '5511988880001', user_id: users[1].id, client_id: null });

  console.log('✅ Seed concluído!');
  console.log('');
  console.log('═══════════════════════════════════════════════');
  console.log('  CREDENCIAIS INICIAIS:');
  console.log('  Admin:    admin@vigiai.com    / Admin@2025!');
  console.log('  Operador: operador@vigiai.com / Operator@2025!');
  console.log('  Cliente:  gerente@bompreco.com / Client@2025!');
  console.log('═══════════════════════════════════════════════');
}

module.exports = { getDb };
