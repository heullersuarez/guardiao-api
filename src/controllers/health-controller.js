export class HealthController {
  constructor(caseService) {
    this.caseService = caseService;
  }

  async check(_request, response) {
    await this.caseService.checkConnection();
    response.sendJson(200, { status: 'ok', database: 'connected' });
  }
}
