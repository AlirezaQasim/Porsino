export function toPersianDigits(value) {
  return String(value ?? '').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

export function formatFieldLabel(field, isRtl) {
  if (!field) return '';
  const label = isRtl ? field.nameFa : field.nameEn;
  if (!field.code) return label;
  if (label.includes(field.code) || label.includes(toPersianDigits(field.code))) return label;
  return isRtl ? `${label} (کد ${toPersianDigits(field.code)})` : `${label} (#${field.code})`;
}
