import { InstallmentModel, isIsoDate } from './installment-model.js';

export class ContractModel {
  static maxItems = 10000;

  static isValid(value) {
    return value !== null
      && typeof value === 'object'
      && !Array.isArray(value)
      && typeof value.id === 'string'
      && value.id.trim().length > 0
      && typeof value.title === 'string'
      && value.title.trim().length > 0
      && typeof value.client === 'string'
      && value.client.trim().length > 0
      && Number.isSafeInteger(value.total)
      && value.total > 0
      && (value.receivedAmount === undefined || (Number.isSafeInteger(value.receivedAmount) && value.receivedAmount >= 0 && value.receivedAmount <= value.total))
      && (value.receivedAt === undefined || isIsoDate(value.receivedAt))
      && isIsoDate(value.created)
      && (value.courtNumber === undefined || typeof value.courtNumber === 'string')
      && (value.notes === undefined || typeof value.notes === 'string')
      && (value.archived === undefined || typeof value.archived === 'boolean')
      && Array.isArray(value.installments)
      && value.installments.every(InstallmentModel.isValid)
      && new Set(value.installments.map((installment) => installment.number)).size === value.installments.length;
  }

  static validateCollection(value) {
    if (!Array.isArray(value) || value.length > ContractModel.maxItems || !value.every(ContractModel.isValid)) {
      const error = new Error(`Envie um array de até ${ContractModel.maxItems} contratos válidos.`);
      error.statusCode = 400;
      throw error;
    }

    const ids = value.map((contract) => contract.id);
    if (new Set(ids).size !== ids.length) {
      const error = new Error('Os identificadores dos contratos precisam ser únicos.');
      error.statusCode = 400;
      throw error;
    }

    return value;
  }

  static fromRows(row, installments) {
    const contract = {
      id: row.id,
      title: row.title,
      client: row.client,
      total: Number(row.total),
      created: row.created,
      installments,
    };
    if (row.courtNumber) contract.courtNumber = row.courtNumber;
    if (row.notes) contract.notes = row.notes;
    if (row.archived) contract.archived = true;
    if (Number(row.receivedAmount) > 0) contract.receivedAmount = Number(row.receivedAmount);
    if (row.receivedAt) contract.receivedAt = row.receivedAt;
    return contract;
  }
}
