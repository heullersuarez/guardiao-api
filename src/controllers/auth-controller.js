export class AuthController {
  constructor(authService) { this.authService = authService; }
  async register(_request, response, body) { response.sendJson(201, await this.authService.register(body ?? {})); }
  async login(_request, response, body) { response.sendJson(200, await this.authService.login(body ?? {})); }
  async google(_request, response, body) { response.sendJson(200, await this.authService.google(body ?? {})); }
  async requestReset(_request, response, body) { response.sendJson(200, await this.authService.requestPasswordReset(body ?? {})); }
  async reset(_request, response, body) { response.sendJson(200, await this.authService.resetPassword(body ?? {})); }
  async me(request, response) { response.sendJson(200, { user: await this.authService.currentUser(request.auth.sub) }); }
}
