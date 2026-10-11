import { createResetToken, hashPassword, hashResetToken, issueToken, verifyPassword } from '../config/auth.js';

const normalizedEmail = (value) => typeof value === 'string' ? value.trim().toLowerCase() : '';
const invalid = (message) => Object.assign(new Error(message), { statusCode: 400 });

export class AuthService {
  constructor(userRepository) { this.userRepository = userRepository; }

  async register({ name, email, password }) {
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = normalizedEmail(email);
    if (cleanName.length < 2 || cleanName.length > 120 || !/^\S+@\S+\.\S+$/.test(cleanEmail)) throw invalid('Informe nome e e-mail válidos.');
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) throw invalid('A senha precisa ter entre 8 e 128 caracteres.');
    if (await this.userRepository.findByEmail(cleanEmail)) throw Object.assign(new Error('Este e-mail já possui cadastro.'), { statusCode: 409 });
    try {
      const user = await this.userRepository.create({ name: cleanName, email: cleanEmail, passwordHash: await hashPassword(password) });
      return this.session(user);
    } catch (error) {
      if (error.code === '23505') throw Object.assign(new Error('Este e-mail já possui cadastro.'), { statusCode: 409 });
      throw error;
    }
  }

  async login({ email, password }) {
    const user = await this.userRepository.findByEmail(normalizedEmail(email));
    if (!user) throw Object.assign(new Error('Este e-mail não está cadastrado.'), { statusCode: 404 });
    if (!user.passwordHash || !(await verifyPassword(typeof password === 'string' ? password : '', user.passwordHash))) {
      throw Object.assign(new Error('Senha incorreta.'), { statusCode: 401 });
    }
    return this.session(user);
  }

  async google({ idToken }) {
    const allowedGoogleClients = (process.env.GOOGLE_CLIENT_IDS || process.env.GOOGLE_CLIENT_ID || '').split(',').map((value) => value.trim()).filter(Boolean);
    if (allowedGoogleClients.length === 0) throw Object.assign(new Error('O login Google ainda não foi configurado na API.'), { statusCode: 503 });
    if (typeof idToken !== 'string' || !idToken) throw invalid('Token Google inválido.');
    const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    const profile = response.ok ? await response.json() : null;
    if (!profile || !allowedGoogleClients.includes(profile.aud) || profile.email_verified !== 'true' || !profile.sub || !profile.email) {
      throw Object.assign(new Error('Não foi possível validar sua conta Google.'), { statusCode: 401 });
    }
    const user = await this.userRepository.findOrCreateGoogle({ sub: profile.sub, name: profile.name || profile.email.split('@')[0], email: normalizedEmail(profile.email) });
    return this.session(user);
  }

  async requestPasswordReset({ email }) {
    const user = await this.userRepository.findByEmail(normalizedEmail(email));
    if (user?.passwordHash) {
      const token = createResetToken();
      await this.userRepository.createResetToken(user.id, hashResetToken(token), new Date(Date.now() + 30 * 60 * 1000));
      const webUrl = process.env.APP_WEB_URL;
      if (process.env.RESEND_API_KEY && process.env.AUTH_EMAIL_FROM) {
        const link = `${(webUrl || 'http://localhost:8081').replace(/\/$/, '')}/?reset_token=${encodeURIComponent(token)}`;
        const result = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: process.env.AUTH_EMAIL_FROM, to: user.email, subject: 'Recuperação de senha — Guardião', html: `<p>Olá, ${escapeHtml(user.name)}.</p><p><a href="${link}">Redefinir senha</a></p><p>O link expira em 30 minutos.</p>` }),
        });
        if (!result.ok) throw Object.assign(new Error('Não foi possível enviar o e-mail de recuperação.'), { statusCode: 502 });
      } else if (process.env.NODE_ENV !== 'production') {
        console.info(`[DEV] Link de recuperação para ${user.email}: ${(webUrl || 'http://localhost:8081').replace(/\/$/, '')}/?reset_token=${token}`);
      } else {
        throw Object.assign(new Error('O serviço de e-mail ainda não foi configurado.'), { statusCode: 503 });
      }
    }
    return { message: 'Se houver uma conta com esse e-mail, enviaremos as instruções para recuperação.' };
  }

  async resetPassword({ token, password }) {
    if (typeof token !== 'string' || !token) throw invalid('Link de recuperação inválido.');
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) throw invalid('A senha precisa ter entre 8 e 128 caracteres.');
    await this.userRepository.resetPassword(hashResetToken(token), await hashPassword(password));
    return { message: 'Senha alterada com sucesso.' };
  }

  async currentUser(id) {
    const user = await this.userRepository.findById(id);
    if (!user) throw Object.assign(new Error('Sessão inválida.'), { statusCode: 401 });
    return user;
  }

  session(user) { return { token: issueToken(user), user: { id: user.id, name: user.name, email: user.email } }; }
}

function escapeHtml(value) { return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }
