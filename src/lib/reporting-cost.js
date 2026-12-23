/** Coût annuel d'un reporting préparé à la main. */
export const yearlyCost = ({ people, hours, rate }) => {
  const values = [people, hours, rate].map(Number);
  return values.every((v) => Number.isFinite(v) && v >= 0) ? values[0] * values[1] * values[2] * 12 : null;
};
