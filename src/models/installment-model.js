export function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export class InstallmentModel {
  static isValid(value) {
    return value !== null
      && typeof value === 'object'
      && !Array.isArray(value)
      && Number.isInteger(value.number)
      && value.number > 0
      && isIsoDate(value.due)
      && Number.isSafeInteger(value.amount)
      && value.amount >= 0
      && (value.paidAt === undefined || isIsoDate(value.paidAt));
  }

  static fromRow(row) {
    const installment = {
      number: row.number,
      due: row.due,
      amount: Number(row.amount),
    };
    if (row.paidAt) installment.paidAt = row.paidAt;
    return installment;
  }
}
