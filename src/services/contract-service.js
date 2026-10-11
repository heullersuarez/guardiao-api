import { ContractModel } from '../models/contract-model.js';

export class ContractService {
  constructor(contractRepository) {
    this.contractRepository = contractRepository;
  }

  checkConnection() {
    return this.contractRepository.checkConnection();
  }

  listContracts(userId) {
    return this.contractRepository.findAll(userId);
  }

  async replaceContracts(userId, input) {
    const contracts = ContractModel.validateCollection(input);
    await this.contractRepository.replaceAll(userId, contracts);
    return { saved: true, count: contracts.length };
  }
}
