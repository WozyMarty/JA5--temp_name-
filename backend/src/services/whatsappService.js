'use strict';
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const path = require('path');
const { getDb } = require('../config/database');
const { quickChat } = require('./aiService');
const { getAlerts, markAlertSentWhatsapp } = require('./alertService');
require('dotenv').config();

let waClient = null;
let isReady = false;

// ─── Inicializar WhatsApp ─────────────────────────────────────────────────────
function initWhatsApp(io) {
  if (process.env.WHATSAPP_ENABLED !== 'true') {
    console.log('[WhatsApp] Desabilitado via .env (WHATSAPP_ENABLED=false)');
    return null;
  }

  console.log('[WhatsApp] Inicializando bot...');

  waClient = new Client({
    authStrategy: new LocalAuth({
      dataPath: path.resolve(__dirname, '../../', process.env.WHATSAPP_SESSION_PATH || './sessions')
    }),
    puppeteer: {
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
    }
  });

  waClient.on('qr', (qr) => {
    console.log('\n══════════════════════════════════════════════');
    console.log('  📱 ESCANEIE O QR CODE ABAIXO COM O WHATSAPP');
    console.log('══════════════════════════════════════════════\n');
    // O pulo do gato: Usamos códigos ANSI customizados (\x1b[8m) que o nosso C++ intercepta
    // para esmagar a FONTE apenas durante o QR Code. E voltamos a usar small: false para ter blocos perfeitos!
    process.stdout.write('\x1b[8m\n');
    qrcode.generate(qr, { small: false });
    process.stdout.write('\x1b[9m\n');
    console.log('\n  (Abra o WhatsApp > Aparelhos Conectados > Conectar Aparelho)');
    console.log('══════════════════════════════════════════════\n');
    if (io) io.emit('whatsapp:qr', { qr });
  });

  waClient.on('ready', () => {
    isReady = true;
    console.log('[WhatsApp] ✅ Bot conectado e pronto!');
    if (io) io.emit('whatsapp:ready', { status: 'connected' });
  });

  waClient.on('disconnected', (reason) => {
    isReady = false;
    console.log('[WhatsApp] Desconectado:', reason);
    if (io) io.emit('whatsapp:disconnected', { reason });
  });

  waClient.on('message', async (msg) => {
    await handleIncomingMessage(msg);
  });

  waClient.initialize();
  return waClient;
}

// ─── Verificar autorização ────────────────────────────────────────────────────
function getAuthorizedUser(phone) {
  const db = getDb();
  // Normalizar: remover @c.us, @g.us e caracteres especiais
  const cleanPhone = phone.replace(/@.*/, '').replace(/\D/g, '');
  const auth = db.prepare(`
    SELECT wa.*, u.id as user_id, u.name, u.email, u.role, u.client_id
    FROM whatsapp_authorized wa
    JOIN users u ON wa.user_id = u.id
    WHERE wa.phone = ? AND wa.active = 1 AND u.active = 1
  `).get(cleanPhone);
  return auth || null;
}

// ─── Processar mensagem recebida ─────────────────────────────────────────────
async function handleIncomingMessage(msg) {
  try {
    console.log(`\n[WhatsApp DEBUG] 📩 Mensagem de: ${msg.from} | fromMe: ${msg.fromMe}`);
    console.log(`[WhatsApp DEBUG] 📝 Texto: "${msg.body}"`);

    // Ignorar mensagens do próprio bot
    if (msg.fromMe) return;

    const senderPhone = msg.from.replace(/@.*/, '');
    const isGroup = msg.from.includes('@g');
    let body = msg.body?.trim();

    // Em grupos: só responde se for mencionado ou mensagem começar com "VIGI" ou "!vigi"
    if (isGroup) {
      const mentioned = await msg.getMentions?.() || [];
      const isMentioned = mentioned.some(m => m.isMe);
      const hasPrefix = /^(vigi|!vigi)/i.test(body);
      if (!isMentioned && !hasPrefix) return;
      body = body.replace(/^!?vigi[,\s]*/i, '').trim();
    }

    if (!body) return;

    const authUser = getAuthorizedUser(senderPhone);

    if (!authUser) {
      await msg.reply(
        '🚫 *Acesso negado*\n\nVocê não está autorizado a interagir com a VIGI.\n' +
        'Entre em contato com a equipe da *[Nome da Empresa]* para solicitar acesso.'
      );
      return;
    }

    const user = {
      id: authUser.user_id,
      name: authUser.name,
      email: authUser.email,
      role: authUser.role,
      client_id: authUser.client_id
    };

    // Comandos especiais
    if (/^(ajuda|help|menu|oi|olá|ola|bom dia|boa tarde|boa noite)$/i.test(body)) {
      await msg.reply(buildMenuMessage(user));
      return;
    }

    // Indicador de digitação
    const chat = await msg.getChat();
    await chat.sendStateTyping();

    // Resposta da IA
    const aiResponse = await quickChat(user, body);
    await msg.reply(aiResponse);

  } catch (err) {
    console.error('[WhatsApp] Erro ao processar mensagem:', err.message);
  }
}

// ─── Menu de ajuda ────────────────────────────────────────────────────────────
function buildMenuMessage(user) {
  const company = process.env.COMPANY_NAME || '[Nome da Empresa]';
  return (
    `👋 Olá, *${user.name}*!\n\n` +
    `Sou a *VIGI*, assistente de monitoramento da *${company}*.\n\n` +
    `📋 *O que posso fazer:*\n` +
    `• "status geral" — ver todos os equipamentos\n` +
    `• "temperatura [equipamento]" — temperatura atual\n` +
    `• "alertas ativos" — ver alertas não resolvidos\n` +
    `• "histórico [equipamento]" — últimas leituras\n\n` +
    `💬 Pode também me fazer perguntas em linguagem natural!`
  );
}

// ─── Enviar alerta proativamente ─────────────────────────────────────────────
async function sendAlertToClient(alert) {
  if (!isReady || !waClient) return false;

  try {
    const db = getDb();
    // Buscar números autorizados do cliente
    // Buscar números do cliente dono do equipamento + Administradores (client_id IS NULL)
    const authorizedNumbers = db.prepare(`
      SELECT phone FROM whatsapp_authorized
      WHERE (client_id = ? OR client_id IS NULL) AND active = 1
    `).all(alert.equipment.client_id);

    for (const { phone } of authorizedNumbers) {
      // Números LID geralmente tem 15 caracteres ou mais. Telefones normais tem 12 ou 13.
      const suffix = phone.length >= 14 ? '@lid' : '@c.us';
      const formattedPhone = `${phone}${suffix}`;
      await waClient.sendMessage(formattedPhone, alert.message);
    }

    markAlertSentWhatsapp(alert.id);
    return true;
  } catch (err) {
    console.error('[WhatsApp] Erro ao enviar alerta:', err.message);
    return false;
  }
}

// ─── Status do bot ────────────────────────────────────────────────────────────
function getStatus() {
  return { connected: isReady, enabled: process.env.WHATSAPP_ENABLED === 'true' };
}

module.exports = { initWhatsApp, sendAlertToClient, getStatus };
