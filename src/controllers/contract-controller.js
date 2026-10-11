export class ContractController {
  constructor(contractService) {
    this.contractService = contractService;
  }

  async list(request, response) {
    const contracts = await this.contractService.listContracts(request.auth.sub);
    response.sendJson(200, { contracts });
  }

  async replace(request, response, body) {
    const result = await this.contractService.replaceContracts(request.auth.sub, body?.contracts);
    response.sendJson(200, result);
  }
}
